"use client";

import { ArrowRight } from "lucide-react";

import { Pill } from "@/components/kit";
import { shortDate, type TermsPreview } from "@/lib/pay-changes";

/* The step between editing a campaign's terms and saving them: each line
   that moves, how many creators sign again, and the day the new terms
   start. A change that is worse for creators cannot start inside a week;
   the date input holds that. */
export function TermsReview({
  preview,
  start,
  onStart,
  busy,
  error,
  onBack,
  onConfirm,
}: {
  preview: TermsPreview;
  start: string;
  onStart: (day: string) => void;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const n = preview.creators;
  return (
    <div>
      <div className="overflow-hidden rounded-[14px] border border-line">
        {preview.lines.map((l) => (
          <div key={l.key} className="flex min-h-[46px] items-center gap-3 border-b border-line px-4 py-2 last:border-b-0">
            <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink">{l.label}</span>
            {l.from ? <span className="text-[14px] font-semibold tabular-nums text-slate-400 line-through">{l.from}</span> : null}
            {l.from ? <ArrowRight size={14} className="shrink-0 text-slate-300" /> : null}
            <span className={`text-[14.5px] font-extrabold tabular-nums ${l.worse ? "text-amber" : "text-green"}`}>{l.to}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <label className="flex items-center gap-2.5 text-[14px] font-bold text-ink">
          Starts
          <input
            type="date"
            value={start}
            min={preview.min_start}
            max={preview.max_start}
            onChange={(e) => {
              const v = e.target.value;
              if (v && v >= preview.min_start && v <= preview.max_start) onStart(v);
            }}
            className="h-10 rounded-[12px] border border-line bg-white px-3 text-[14px] font-semibold text-ink outline-none focus:border-blue-600"
          />
        </label>
        <span className="text-[13.5px] font-semibold text-slate-500">
          {n === 1 ? "1 creator signs again" : `${n} creators sign again`}
          {preview.worse ? ` · earliest ${shortDate(preview.min_start)}` : ""}
        </span>
      </div>
      {error ? <div className="mt-3 text-[13px] font-semibold text-danger">{error}</div> : null}
      <div className="mt-5 flex justify-end gap-2">
        <Pill variant="quiet" onClick={onBack}>
          Back
        </Pill>
        <Pill loading={busy} onClick={onConfirm}>
          Send new agreement
        </Pill>
      </div>
    </div>
  );
}
