"use client";

import { Bell, ChevronLeft, ChevronRight, ExternalLink, FileText, Search } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { remindUnsigned } from "@/app/manager/market/terms-actions";
import { AgreementReader, type BaseAgreement } from "@/components/admin/contracts/AgreementReader";
import { Avatar, Card, Chip, PageHead, Pill, type ChipTone } from "@/components/kit";
import type { ContractRow, ContractState } from "@/lib/admin/contracts";
import { shortDate, signedCount, type TermsProgress } from "@/lib/pay-changes";

/* The company's creator agreements. Signed: creators on the team. Waiting:
   sent and not signed yet. Ended: signed by creators who have since left.
   Each row opens the agreement itself. Nothing scrolls: rows page. While a
   change to the campaign's terms is being signed, it sits above the list:
   the day it starts, how many have signed, and a nudge for the rest. */

/* Rows a page: as many as the window holds under the title, the tabs and the
   pager (and the change in progress, when there is one), 7 at most. */
const ROW = 72;
function usePerPage(above: number): number {
  const height = useSyncExternalStore(
    (notify) => {
      window.addEventListener("resize", notify);
      return () => window.removeEventListener("resize", notify);
    },
    () => window.innerHeight,
    () => 900,
  );
  return Math.max(2, Math.min(7, Math.floor((height - above) / ROW)));
}

const TABS: [ContractState, string][] = [
  ["signed", "Signed"],
  ["waiting", "Waiting"],
  ["ended", "Ended"],
];

const CHIP: Record<ContractState, [string, ChipTone]> = {
  signed: ["Signed", "green"],
  waiting: ["Waiting", "amber"],
  ended: ["Ended", "slate"],
};

function day(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function ContractsView({
  rows,
  progress = null,
  agreement = null,
}: {
  rows: ContractRow[];
  progress?: TermsProgress | null;
  /** The agreement every creator signs, read on the whole screen. */
  agreement?: BaseAgreement | null;
}) {
  const [reading, setReading] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [reminded, setReminded] = useState<string | null>(null);
  const remind = async () => {
    if (!progress || reminding) return;
    setReminding(true);
    const r = await remindUnsigned(progress.change.id);
    setReminding(false);
    setReminded(r.ok ? (r.data > 0 ? "Reminded" : "Reminded today") : r.error);
  };
  const [tab, setTab] = useState<ContractState>(() => TABS.map(([t]) => t).find((t) => rows.some((r) => r.state === t)) ?? "signed");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const PER_PAGE = usePerPage(progress ? 440 : 330);

  const q = query.trim().toLowerCase();
  const shown = rows.filter((r) => r.state === tab && (!q || r.creator.toLowerCase().includes(q) || r.campaign.toLowerCase().includes(q)));
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const at = Math.min(page, pages - 1);
  const visible = shown.slice(at * PER_PAGE, at * PER_PAGE + PER_PAGE);

  const navDisc =
    "inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center border border-line bg-white text-ink rounded-pill disabled:cursor-default disabled:opacity-30";

  return (
    <div>
      <PageHead
        title="Contracts"
        right={
          <div className="flex items-center gap-2.5">
          {agreement ? (
            <Pill size="sm" variant="tint" icon={FileText} onClick={() => setReading(true)}>
              Creator agreement
            </Pill>
          ) : null}
          <label className="flex h-[38px] w-[240px] items-center gap-2 rounded-full border border-line bg-white px-3.5 focus-within:border-blue-500">
            <Search size={15} className="text-slate-400" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search"
              aria-label="Search contracts"
              className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] font-semibold text-ink outline-none placeholder:text-slate-300"
            />
          </label>
          </div>
        }
      />
      {reading && agreement ? <AgreementReader agreement={agreement} onClose={() => setReading(false)} /> : null}
      {progress ? (
        <div className="mb-4 flex flex-wrap items-center gap-2.5 rounded-[16px] border border-line bg-white px-4 py-3 shadow-card">
          <span className="text-[15px] font-bold text-ink">New agreement</span>
          <Chip tone="blue">Starts {shortDate(progress.change.starts_on)}</Chip>
          <Chip tone="amber">
            {signedCount(progress.creators)} of {progress.creators.length} signed
          </Chip>
          <span className="flex-1" />
          {reminded ? (
            <span className="text-[13px] font-bold text-slate-500">{reminded}</span>
          ) : (
            <Pill size="sm" variant="tint" icon={Bell} loading={reminding} onClick={() => void remind()}>
              Remind
            </Pill>
          )}
        </div>
      ) : null}
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([t, label]) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTab(t);
              setPage(0);
            }}
            className={`cursor-pointer rounded-full border px-4 py-1.5 text-[13.5px] font-bold transition-colors ${
              tab === t ? "border-ink bg-ink text-white" : "border-line bg-white text-slate-500 hover:text-ink"
            }`}
          >
            {label} {rows.filter((r) => r.state === t).length}
          </button>
        ))}
      </div>
      <Card pad={0} className="overflow-hidden">
        {visible.length === 0 ? <p className="m-0 px-5 py-[22px] text-[13.5px] font-semibold text-slate-400">Nothing here.</p> : null}
        {visible.map((r) => {
          const [label, tone] = r.update === "overdue" ? (["Overdue", "slate"] as [string, ChipTone]) : CHIP[r.state];
          /* A new agreement waiting on someone already in the campaign has no copy to open until it is signed. */
          const Row = r.update ? "div" : "a";
          return (
            <Row
              key={r.id}
              {...(r.update ? {} : { href: `/agreements/${r.id}`, target: "_blank", rel: "noreferrer" })}
              className={`flex min-h-[72px] items-center gap-3.5 border-b border-line px-4 py-3 no-underline sm:px-5 transition-colors last:border-b-0 ${r.update ? "" : "hover:bg-fill-quiet"}`}
            >
              <Avatar name={r.creator} size={38} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-ink">{r.creator}</span>
                <span className="mt-0.5 block truncate text-[13px] font-semibold text-slate-400">{r.update ? `New terms, starts ${shortDate(r.startDate)}` : r.campaign}<span className="sm:hidden"> · {day(r.at)}</span></span>
              </span>
              <span className="hidden w-[130px] text-right text-[13.5px] sm:block font-semibold tabular-nums text-slate-500">{day(r.at)}</span>
              <span className="flex shrink-0 justify-end sm:w-[92px]">
                <Chip tone={tone}>{label}</Chip>
              </span>
              <ExternalLink size={16} className={`shrink-0 text-slate-300 max-sm:hidden ${r.update ? "invisible" : ""}`} />
            </Row>
          );
        })}
      </Card>
      {pages > 1 ? (
        <div className="mt-3 flex items-center justify-end gap-2">
          <button type="button" aria-label="Previous page" disabled={at === 0} onClick={() => setPage(at - 1)} className={navDisc}>
            <ChevronLeft size={16} />
          </button>
          <span className="text-[13px] font-bold text-slate-500">
            {at + 1} / {pages}
          </span>
          <button type="button" aria-label="Next page" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} className={navDisc}>
            <ChevronRight size={16} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
