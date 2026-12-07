"use client";

import { ChevronLeft, ChevronRight, ExternalLink, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import {
  billBudgetNow,
  listCompanyInvoices,
  sendBudgetInvoice,
  setCreatorBudget,
  type CompanyInvoice,
} from "@/app/ops/companies/[id]/actions";
import { Card, Chip, Label, Pill } from "@/components/kit";
import { money } from "@/lib/ops/mock-data";
import { reloadIfNotOps } from "@/lib/ops/session";
import type { Company, CompanyBilling as Billing } from "@/lib/ops/types";

/* Billing for one company: what it is on, what it has left to pay creators
   with, and the invoices Noni sends it. The company picks its own plan in
   its dashboard, so the plan is only shown here. */

const PLAN_NAMES: Record<string, string> = {
  starter_monthly: "Starter, monthly",
  starter_annual: "Starter, annual",
  premium_monthly: "Premium, monthly",
  premium_annual: "Premium, annual",
  managed_monthly: "Done for you, monthly",
  managed_annual: "Done for you, annual",
  enterprise: "Enterprise",
};

const KINDS = [
  ["budget", "Creator budget"],
  ["plan", "Plan"],
] as const;
type Kind = (typeof KINDS)[number][0];

const STATUS: Record<CompanyInvoice["status"], { label: string; tone: "green" | "amber" | "slate" }> = {
  paid: { label: "Paid", tone: "green" },
  open: { label: "Sent", tone: "amber" },
  void: { label: "Voided", tone: "slate" },
};

/* A phone shows one of the three at a time; a laptop shows them all. */
const PANES = ["Invoice", "Budget", "Sent"] as const;
type Pane = (typeof PANES)[number];

const PAGE = 4;
const FIELD =
  "box-border min-w-0 flex-1 border border-line bg-white px-3.5 py-2.5 text-[14.5px] font-semibold text-ink outline-none rounded-ops-sm sm:w-[130px] sm:flex-none";

type Note = { ok: boolean; text: string } | null;

function NoteLine({ note }: { note: Note }) {
  if (!note) return null;
  return (
    <p
      role={note.ok ? "status" : "alert"}
      className={`mb-0 mt-3 text-[13px] font-semibold ${note.ok ? "text-green" : "text-danger"}`}
    >
      {note.text}
    </p>
  );
}

const dollars = (v: string) => Number(v.replace(/[$,\s]/g, ""));

export function CompanyBilling({
  company,
  billing,
  preview,
}: {
  company: Company;
  billing: Billing | null;
  /** Sample invoices for the internal preview; nothing is read or sent. */
  preview?: CompanyInvoice[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("budget");
  const [amount, setAmount] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [budget, setBudget] = useState(billing?.monthly ? String(billing.monthly) : "");
  const [busy, setBusy] = useState<"invoice" | "budget" | "month" | null>(null);
  const [invoiceNote, setInvoiceNote] = useState<Note>(null);
  const [budgetNote, setBudgetNote] = useState<Note>(null);
  const [invoices, setInvoices] = useState<CompanyInvoice[] | null>(preview ?? null);
  const [listError, setListError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [pane, setPane] = useState<Pane>("Invoice");

  const loadInvoices = useCallback(async () => {
    const result = await listCompanyInvoices({ companyId: company.id });
    if (!result.ok) {
      if (!reloadIfNotOps(result.error)) setListError(result.error);
      return;
    }
    setListError(null);
    setInvoices(result.invoices);
  }, [company.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!preview) void loadInvoices();
  }, [loadInvoices, preview]);

  if (!billing) return null;
  const b = billing;
  const monthName = new Date().toLocaleDateString("en-US", { month: "long" });
  const hasPlan = Boolean(b.plan) && b.status !== "none";
  const value = dollars(amount);
  const valid = Number.isInteger(value) && value > 0;

  const sendInvoice = async () => {
    setBusy("invoice");
    setInvoiceNote(null);
    const result = await sendBudgetInvoice({ companyId: company.id, dollars: value, kind });
    setBusy(null);
    setConfirming(false);
    if (!result.ok) {
      if (!reloadIfNotOps(result.error)) setInvoiceNote({ ok: false, text: result.error });
      return;
    }
    setInvoiceNote({ ok: true, text: `${money(value)} sent to ${result.email ?? company.admin.email}.` });
    setAmount("");
    setPage(0);
    void loadInvoices();
  };

  const saveBudget = async () => {
    setBusy("budget");
    setBudgetNote(null);
    const result = await setCreatorBudget({ companyId: company.id, dollars: dollars(budget) || 0 });
    setBusy(null);
    if (!result.ok) {
      if (!reloadIfNotOps(result.error)) setBudgetNote({ ok: false, text: result.error });
      return;
    }
    setBudgetNote({ ok: true, text: "Saved." });
    router.refresh();
  };

  const sendMonth = async () => {
    setBusy("month");
    setBudgetNote(null);
    const result = await billBudgetNow({ companyId: company.id });
    setBusy(null);
    if (!result.ok) {
      if (!reloadIfNotOps(result.error)) setBudgetNote({ ok: false, text: result.error });
      return;
    }
    setBudgetNote({ ok: true, text: result.text ?? "Done." });
    void loadInvoices();
    router.refresh();
  };

  const pages = Math.max(1, Math.ceil((invoices?.length ?? 0) / PAGE));
  const shown = (invoices ?? []).slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="flex flex-col gap-3.5">
      <Card pad={20}>
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
          {(
            [
              ["Plan", b.plan ? (PLAN_NAMES[b.plan] ?? b.plan) : "None"],
              ["Monthly budget", money(b.monthly)],
              [`Spent in ${monthName}`, money(b.spent)],
              ["Balance", money(b.balance ?? 0)],
            ] as const
          ).map(([label, text]) => (
            <span key={label} className="min-w-0">
              <span className="block text-[12px] font-semibold text-slate-400">{label}</span>
              <span className="mt-1 block truncate text-[20px] font-bold tracking-[-0.4px] text-ink">
                {text}
              </span>
            </span>
          ))}
        </div>
      </Card>

      <div className="flex gap-1 self-start bg-fill-quiet p-1 rounded-pill md:hidden">
        {PANES.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={pane === p}
            onClick={() => setPane(p)}
            className={`cursor-pointer border-none px-3.5 py-1.5 text-[13px] font-bold rounded-pill ${
              pane === p ? "bg-white text-ink shadow-card" : "bg-transparent text-slate-500"
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <div className={`gap-3.5 md:grid md:grid-cols-2 ${pane === "Sent" ? "hidden" : ""}`}>
        <Card pad={20} className={pane === "Invoice" ? "" : "hidden md:block"}>
          <Label className="mb-3 block">Send invoice</Label>
          <div className="mb-3 inline-flex gap-1 bg-fill-quiet p-1 rounded-pill">
            {KINDS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={kind === key}
                onClick={() => {
                  setKind(key);
                  setConfirming(false);
                }}
                className={`cursor-pointer border-none px-3.5 py-1.5 text-[13px] font-bold rounded-pill ${
                  kind === key ? "bg-white text-ink shadow-card" : "bg-transparent text-slate-500"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Invoice amount in dollars"
              className={FIELD}
              inputMode="numeric"
              placeholder="$0"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setConfirming(false);
              }}
            />
            {confirming ? (
              <>
                <Pill size="sm" icon={Send} loading={busy === "invoice"} onClick={() => void sendInvoice()}>
                  Send {money(value)}
                </Pill>
                <Pill size="sm" variant="quiet" disabled={busy !== null} onClick={() => setConfirming(false)}>
                  Cancel
                </Pill>
              </>
            ) : (
              <Pill
                size="sm"
                icon={Send}
                disabled={!valid || busy !== null}
                onClick={() => {
                  setInvoiceNote(null);
                  setConfirming(true);
                }}
              >
                Send invoice
              </Pill>
            )}
          </div>
          {confirming ? (
            <p className="mb-0 mt-3 truncate text-[13px] font-semibold text-slate-500">
              To {company.admin.email}
            </p>
          ) : (
            <NoteLine note={invoiceNote} />
          )}
        </Card>

        <Card pad={20} className={pane === "Budget" ? "" : "hidden md:block"}>
          <Label className="mb-3 block">Monthly budget</Label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Monthly budget in dollars"
              className={FIELD}
              inputMode="numeric"
              placeholder="$0"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
            <Pill
              size="sm"
              variant="quiet"
              loading={busy === "budget"}
              disabled={busy !== null && busy !== "budget"}
              onClick={() => void saveBudget()}
            >
              Save
            </Pill>
            {hasPlan && b.monthly > 0 ? (
              <Pill
                size="sm"
                variant="tint"
                loading={busy === "month"}
                disabled={busy !== null && busy !== "month"}
                onClick={() => void sendMonth()}
              >
                Send {monthName}
              </Pill>
            ) : null}
          </div>
          <NoteLine note={budgetNote} />
        </Card>
      </div>

      <Card pad={0} className={pane === "Sent" ? "" : "hidden md:block"}>
        <div className="flex items-center gap-2 px-5 pb-2 pt-4">
          <Label className="flex-1">Invoices</Label>
          {pages > 1 ? (
            <span className="flex items-center gap-1 text-[12.5px] font-semibold text-slate-400">
              <button
                type="button"
                aria-label="Newer invoices"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border-none bg-fill-quiet text-ink rounded-pill disabled:cursor-default disabled:opacity-35"
              >
                <ChevronLeft size={14} />
              </button>
              {page + 1} of {pages}
              <button
                type="button"
                aria-label="Older invoices"
                disabled={page >= pages - 1}
                onClick={() => setPage(page + 1)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center border-none bg-fill-quiet text-ink rounded-pill disabled:cursor-default disabled:opacity-35"
              >
                <ChevronRight size={14} />
              </button>
            </span>
          ) : null}
        </div>
        {listError ? (
          <p role="alert" className="m-0 border-t border-line px-5 py-3 text-[13px] font-semibold text-danger">
            {listError}
          </p>
        ) : invoices === null ? (
          <p className="m-0 border-t border-line px-5 py-3 text-[13px] font-semibold text-slate-400">Loading…</p>
        ) : invoices.length === 0 ? (
          <p className="m-0 border-t border-line px-5 py-3 text-[13px] font-semibold text-slate-400">None yet</p>
        ) : (
          shown.map((inv) => (
            <div key={inv.id} className="flex items-center gap-3 border-t border-line px-5 py-2.5">
              <span className="w-[52px] shrink-0 text-[13px] font-semibold text-slate-400">{inv.date}</span>
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink">{inv.what}</span>
              <Chip tone={STATUS[inv.status].tone}>{STATUS[inv.status].label}</Chip>
              <span className="w-[64px] shrink-0 text-right text-[14px] font-bold text-ink">{money(inv.amount)}</span>
              {inv.url ? (
                <a
                  href={inv.url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Open invoice"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center text-slate-400 hover:text-ink"
                >
                  <ExternalLink size={14} />
                </a>
              ) : (
                <span className="w-7 shrink-0" />
              )}
            </div>
          ))
        )}
      </Card>
    </div>
  );
}
