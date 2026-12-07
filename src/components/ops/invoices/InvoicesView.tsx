"use client";

import { Check, ChevronLeft, ChevronRight, Receipt, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { saveBudget, sendInvoice } from "@/app/ops/invoices/actions";
import { CompanyMark } from "@/components/CompanySwitcher";
import { Chip, FilterChips, ListCard, ListEmpty, ListPage, PageHead, Pill, type ChipTone } from "@/components/kit";
import {
  invoiceFor,
  isLow,
  shareLeft,
  shiftMonth,
  type BalanceRow,
  type InvoiceData,
  type SentInvoice,
} from "@/lib/ops/invoices";

/* Creator budget invoices. To send and Funded list companies: what each
   has left of its budget, lowest first, the budget agreed on the call
   (typed here) and the invoice that fills the balance back up. Send is one
   press a row, or Send all. Sent and Paid list invoices; the month pages
   the paid ones. Only the card scrolls.

   A sent row stays where it is: the plane glides off, the check draws, the
   tab it is going to tints, then the row fades and closes up. The page data
   changes the moment the invoice is made, so the row is held here until
   then. */

const FILTERS = [
  ["todo", "To send"],
  ["funded", "Funded"],
  ["sent", "Sent"],
  ["paid", "Paid"],
] as const;
type Filter = (typeof FILTERS)[number][0];

const DONE_CHIP: Record<Done["status"], [string, ChipTone]> = {
  open: ["Sent", "blue"],
  paid: ["Paid", "green"],
  skipped: ["Covered", "green"],
};

type Done = { status: "paid" | "open" | "skipped"; amountCents: number };

/** A row kept on screen through its send: as it was when pressed, on the tab it was on. */
type Held = { row: BalanceRow; from: "todo" | "funded"; out: boolean };

/** How long the sent row stays before it leaves, and how long leaving takes. */
const HOLD_MS = 1500;
const LEAVE_MS = 380;

/** The tab a sent invoice lands on. */
const LANDS: Record<Done["status"], Filter> = { open: "sent", paid: "paid", skipped: "funded" };

function money(cents: number): string {
  const whole = cents % 100 === 0;
  return `$${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function dollarsOf(text: string): number {
  return Number(text.replace(/[$,\s]/g, "") || "0");
}

function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function dayLabel(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** Where a company sits. Money already invoiced counts as on its way, so a
    company waiting on an unpaid invoice is listed under Sent only. */
function bucket(r: BalanceRow): "todo" | "funded" | null {
  if (r.budgetCents <= 0) return "todo";
  const due = invoiceFor(r.budgetCents, r.balanceCents, r.unpaidCents) > 0;
  if (due && isLow(r.budgetCents, Math.max(0, r.balanceCents) + r.unpaidCents)) return "todo";
  return r.unpaidCents > 0 ? null : "funded";
}

/** What is left of the budget: a bar and the two figures. */
function Left({ budgetCents, balanceCents }: { budgetCents: number; balanceCents: number }) {
  const left = Math.max(0, balanceCents);
  const low = isLow(budgetCents, left);
  return (
    <span className="mt-1.5 flex items-center gap-2.5">
      <span
        role="progressbar"
        aria-label="Budget left"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(shareLeft(budgetCents, left) * 100)}
        className="h-1.5 w-[120px] shrink-0 overflow-hidden bg-fill-quiet rounded-pill"
      >
        <span
          className={`block h-full rounded-pill ${low ? "bg-amber" : "bg-blue-500"}`}
          style={{ width: `${shareLeft(budgetCents, left) * 100}%` }}
        />
      </span>
      <span className={`truncate text-[13px] font-semibold tabular-nums ${low ? "text-amber" : "text-slate-400"}`}>
        {money(left)} left of {money(budgetCents)}
      </span>
    </span>
  );
}

export function InvoicesView({
  month,
  current,
  paging,
  data,
  preview = false,
}: {
  month: string;
  current: boolean;
  /** The month was picked, so the page opens on Paid. */
  paging: boolean;
  data: InvoiceData;
  /** The dev preview: Send sends nothing and answers as sent. */
  preview?: boolean;
}) {
  const router = useRouter();
  const { balances, open, paid } = data;
  const [held, setHeld] = useState<Record<string, Held>>({});
  const [flash, setFlash] = useState<Filter | null>(null);
  const inTab = (r: BalanceRow, f: Filter) => (held[r.companyId] ? held[r.companyId].from === f : bucket(r) === f);
  const count = (f: Filter) =>
    f === "sent" ? open.length : f === "paid" ? paid.length : balances.filter((r) => inTab(r, f)).length;
  /* Opens on the first tab that has something in it. */
  const [filter, setFilter] = useState<Filter>(() =>
    paging ? "paid" : (FILTERS.map(([f]) => f).find((f) => count(f) > 0) ?? "todo"),
  );
  const [budgets, setBudgets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<Record<string, Done>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sendingAll, setSendingAll] = useState(false);

  const budgetText = (r: BalanceRow) => budgets[r.companyId] ?? (r.budgetCents > 0 ? String(r.budgetCents / 100) : "");
  const budgetCents = (r: BalanceRow) => {
    const d = dollarsOf(budgetText(r));
    return Number.isFinite(d) && d > 0 ? Math.round(d) * 100 : 0;
  };
  const amountOf = (r: BalanceRow) => invoiceFor(budgetCents(r), r.balanceCents, r.unpaidCents);
  const canSend = (r: BalanceRow) => !done[r.companyId] && r.planActive && amountOf(r) > 0;

  const shown =
    filter === "todo" || filter === "funded"
      ? balances.filter((r) => inTab(r, filter)).map((r) => held[r.companyId]?.row ?? r)
      : [];
  const sendable = balances.filter((r) => bucket(r) === "todo" && canSend(r));
  const balanceOf = new Map(balances.map((r) => [r.companyId, r]));

  const send = async (r: BalanceRow): Promise<boolean> => {
    const id = r.companyId;
    const from = bucket(r);
    setBusy((b) => ({ ...b, [id]: true }));
    setErrors((e) => ({ ...e, [id]: "" }));
    if (from) setHeld((h) => ({ ...h, [id]: { row: r, from, out: false } }));
    const drop = () =>
      setHeld((h) => {
        const rest = { ...h };
        delete rest[id];
        return rest;
      });
    const typed = budgetCents(r);
    const result = preview
      ? await new Promise<Awaited<ReturnType<typeof sendInvoice>>>((done) =>
          window.setTimeout(() => done({ ok: true, status: "open", amountCents: amountOf(r) }), 700),
        )
      : await sendInvoice({
          companyId: id,
          ...(typed !== r.budgetCents ? { budgetDollars: typed / 100 } : {}),
        });
    setBusy((b) => ({ ...b, [id]: false }));
    if (!result.ok) {
      drop();
      setErrors((e) => ({ ...e, [id]: result.error }));
      return false;
    }
    setDone((d) => ({ ...d, [id]: { status: result.status, amountCents: result.amountCents } }));
    setFlash(LANDS[result.status]);
    window.setTimeout(() => setHeld((h) => (h[id] ? { ...h, [id]: { ...h[id], out: true } } : h)), HOLD_MS);
    window.setTimeout(() => {
      drop();
      setDone((d) => {
        const rest = { ...d };
        delete rest[id];
        return rest;
      });
      setFlash(null);
      if (!preview) router.refresh();
    }, HOLD_MS + LEAVE_MS);
    return true;
  };

  const sendOne = (r: BalanceRow) => send(r);

  const sendAll = async () => {
    setSendingAll(true);
    for (const r of sendable) await send(r);
    setSendingAll(false);
  };

  const commitBudget = async (r: BalanceRow) => {
    const typed = budgetCents(r);
    if (typed === r.budgetCents || budgets[r.companyId] === undefined) return;
    const result = await saveBudget({ companyId: r.companyId, dollars: typed / 100 });
    if (!result.ok) setErrors((e) => ({ ...e, [r.companyId]: result.error }));
    else router.refresh();
  };

  const navDisc =
    "inline-flex h-[34px] w-[34px] items-center justify-center border border-line bg-white text-ink no-underline rounded-pill";
  const rowBase = "flex min-h-[64px] items-center gap-3.5 px-5 py-2.5";
  const rowClass = `${rowBase} border-b border-line last:border-b-0`;
  const nameClass = "block truncate text-[15px] font-bold text-ink no-underline hover:text-blue-600";
  const amountClass = "w-[92px] text-right text-[17px] font-bold tracking-[-0.3px] tabular-nums text-ink";

  const invoiceRow = (inv: SentInvoice) => {
    const company = balanceOf.get(inv.companyId);
    const facts =
      inv.status === "open" && company
        ? `${dayLabel(inv.day)} · ${money(Math.max(0, company.balanceCents))} left`
        : `${dayLabel(inv.day)} · ${money(inv.budgetCents)} budget`;
    return (
      <div key={inv.id} className={rowClass}>
        <CompanyMark name={inv.name} logoPath={inv.logoPath} size={38} />
        <span className="min-w-0 flex-1">
          <Link href={`/ops/companies/${inv.companyId}`} className={nameClass}>
            {inv.name}
          </Link>
          <span className="mt-0.5 block truncate text-[13px] font-semibold tabular-nums text-slate-400">{facts}</span>
        </span>
        <span className={amountClass}>{money(inv.amountCents)}</span>
        <span className="flex w-[104px] justify-end">
          <Chip tone={inv.status === "paid" ? "green" : "blue"}>{inv.status === "paid" ? "Paid" : "Sent"}</Chip>
        </span>
      </div>
    );
  };

  const companyRow = (r: BalanceRow) => {
    const id = r.companyId;
    const finished = done[id];
    const typed = budgetCents(r);
    const amount = finished ? finished.amountCents : amountOf(r);
    const error = errors[id] || r.error;
    const leaving = held[id]?.out === true;
    return (
      <div
        key={id}
        style={{ transitionDuration: `${LEAVE_MS}ms` }}
        className={`grid border-b border-line transition-[grid-template-rows,opacity] ease-om last:border-b-0 ${
          leaving ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]"
        }`}
      >
      <div className="min-h-0 overflow-hidden">
      <div className={`${rowBase} transition-colors duration-500 ease-om ${finished ? "bg-blue-50/60" : ""}`}>
        <CompanyMark name={r.name} logoPath={r.logoPath} size={38} />
        <span className="min-w-0 flex-1">
          <Link href={`/ops/companies/${id}`} className={nameClass}>
            {r.name}
          </Link>
          {typed > 0 ? <Left budgetCents={typed} balanceCents={r.balanceCents} /> : null}
          {error ? (
            <span role="alert" className="mt-1 block truncate text-[13px] font-semibold text-danger">
              {error}
            </span>
          ) : null}
        </span>
        {finished ? null : (
          <label className="flex items-center gap-1.5 border border-line bg-white px-3 py-2 rounded-ops-sm focus-within:border-blue-500">
            <span className="text-[14px] font-bold text-slate-400">$</span>
            <input
              aria-label={`${r.name} monthly budget`}
              inputMode="numeric"
              placeholder="Budget"
              value={budgetText(r)}
              onChange={(e) => setBudgets((b) => ({ ...b, [id]: e.target.value.replace(/[^\d,]/g, "") }))}
              onBlur={() => void commitBudget(r)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canSend(r)) void sendOne(r);
              }}
              className="w-[84px] border-0 bg-transparent p-0 text-[14.5px] font-bold text-ink outline-none placeholder:font-semibold placeholder:text-slate-300"
            />
            <span className="text-[12.5px] font-semibold text-slate-400">/mo</span>
          </label>
        )}
        <span className={amountClass}>{!finished && (typed === 0 || amount === 0) ? "" : money(amount)}</span>
        <span className="flex w-[104px] justify-end">
          {finished ? (
            <span className="relative inline-flex">
              <Send
                size={15}
                aria-hidden
                className="absolute right-3 top-1/2 -mt-[7.5px] text-blue-600 [animation:om-send-fly_460ms_var(--ease-om)_both]"
              />
              <Chip tone={DONE_CHIP[finished.status][1]} className="[animation:om-fade_260ms_var(--ease-om)_240ms_both]">
                <Check
                  size={13}
                  strokeWidth={3}
                  className="[animation:om-draw_340ms_var(--ease-om)_420ms_both] [stroke-dasharray:24]"
                />
                {DONE_CHIP[finished.status][0]}
              </Chip>
            </span>
          ) : !r.planActive ? (
            <Chip tone="slate">No plan</Chip>
          ) : typed > 0 && amount === 0 ? (
            <Chip tone="green">Covered</Chip>
          ) : (
            <Pill
              size="sm"
              icon={Send}
              loading={busy[id]}
              disabled={!canSend(r) || busy[id] || sendingAll}
              onClick={() => void sendOne(r)}
            >
              Send
            </Pill>
          )}
        </span>
      </div>
      </div>
      </div>
    );
  };

  const empty = count(filter) === 0;

  return (
    <ListPage>
      <PageHead
        title="Invoices"
        right={
          <>
            {filter === "paid" ? (
              <span className="flex items-center gap-2">
                <Link href={`/ops/invoices?m=${shiftMonth(month, -1)}`} aria-label="Earlier month" className={navDisc}>
                  <ChevronLeft size={16} />
                </Link>
                <span className="min-w-[132px] text-center text-[14.5px] font-bold text-ink">{monthLabel(month)}</span>
                {current ? (
                  <span className={`${navDisc} opacity-30`} aria-hidden>
                    <ChevronRight size={16} />
                  </span>
                ) : (
                  <Link href={`/ops/invoices?m=${shiftMonth(month, 1)}`} aria-label="Later month" className={navDisc}>
                    <ChevronRight size={16} />
                  </Link>
                )}
              </span>
            ) : null}
            {filter === "todo" && (sendable.length > 1 || sendingAll) ? (
              <Pill size="sm" icon={Send} loading={sendingAll} disabled={sendingAll} onClick={() => void sendAll()}>
                Send all {sendable.length || ""}
              </Pill>
            ) : null}
          </>
        }
      />
      <FilterChips filters={FILTERS} active={filter} count={count} onSelect={setFilter} flash={flash} />
      <ListCard>
        {empty ? <ListEmpty icon={Receipt}>No invoices here</ListEmpty> : null}
        {shown.map(companyRow)}
        {filter === "sent" ? open.map(invoiceRow) : null}
        {filter === "paid" ? paid.map(invoiceRow) : null}
      </ListCard>
    </ListPage>
  );
}
