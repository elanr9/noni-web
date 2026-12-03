import Link from "next/link";

import { CompanyMark } from "@/components/CompanySwitcher";
import { Chip, ListCard, ListEmpty, ListPage, PageHead } from "@/components/kit";

export type OpsScoutRow = {
  id: string;
  name: string;
  website: string | null;
  logoPath: string | null;
  matches: number;
  contacted: number;
  joined: number;
  lastRun: { status: string; at: string } | null;
  /** The company asked for a new search and is waiting on it. */
  requested: boolean;
};

const RUNNING = new Set(["planning", "searching", "enriching", "vetting"]);

const COLS = [
  ["Matches", "matches"],
  ["Contacted", "contacted"],
  ["Joined", "joined"],
] as const;

const col = "w-[88px] shrink-0 text-right";

/* One screen: every company in one card. Companies Scout has found
   something for come first. */
export function OpsScoutList({ rows }: { rows: OpsScoutRow[] }) {
  const found = (r: OpsScoutRow) => r.matches + r.contacted + r.joined;
  const shown = [...rows].sort((a, b) => Number(b.requested) - Number(a.requested) || Number(found(b) > 0) - Number(found(a) > 0));
  return (
    <ListPage>
      <PageHead title="Scout" />
      <ListCard
        head={
          <>
            <span className="flex-1">Company</span>
            {COLS.map(([label]) => (
              <span key={label} className={col}>
                {label}
              </span>
            ))}
          </>
        }
      >
        {shown.length === 0 ? <ListEmpty>No companies yet</ListEmpty> : null}
        {shown.map((r) => (
          <Link
            key={r.id}
            href={`/ops/scout/${r.id}`}
            className="flex h-[54px] items-center gap-3.5 border-b border-line px-5 no-underline transition-colors duration-[160ms] ease-om last:border-b-0 hover:bg-fill-quiet"
          >
            <CompanyMark name={r.name} logoPath={r.logoPath} size={30} />
            <span className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="truncate text-[14.5px] font-bold text-ink">{r.name}</span>
              {r.lastRun && RUNNING.has(r.lastRun.status) ? <Chip tone="amber">Searching</Chip> : null}
              {r.requested ? <Chip tone="blue">Search requested</Chip> : null}
            </span>
            {COLS.map(([label, key]) => (
              <span
                key={label}
                className={`${col} text-[15px] font-bold tabular-nums ${r[key] > 0 ? "text-ink" : "text-slate-300"}`}
              >
                {r[key]}
              </span>
            ))}
          </Link>
        ))}
      </ListCard>
    </ListPage>
  );
}
