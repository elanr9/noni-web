"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import {
  declinePayRequest,
  loadCompanyPay,
  previewCompanyPay,
  saveCompanyPay,
  type CompanyPayData,
} from "@/app/ops/companies/[id]/pay-actions";
import { TermsReview } from "@/components/campaign/TermsReview";
import { TYPE_RATES } from "@/lib/campaign-terms";
import { reloadIfNotOps } from "@/lib/ops/session";
import { Avatar, Card, Chip, Field, Modal, Pill, Tabs, type ChipTone } from "@/components/kit";
import {
  UPDATE_LABEL,
  WEEKDAYS,
  shortDate,
  signedCount,
  type TermsChange,
  type TermsNumbers,
  type TermsPreview,
  type UpdateState,
} from "@/lib/pay-changes";

/* How a company pays its creators, set by Noni. Any numbers: zero turns a
   pay line off. Saving sends every creator who signed the old terms a new
   agreement with the day it starts. Four views, one at a time, so nothing
   scrolls: the pay, the posting target, who has signed the newest change,
   and every change before it. */

const VIEWS = ["Pay", "Posting", "Signing", "History"] as const;
type View = (typeof VIEWS)[number];

/* Rows a page: fewer on a short screen (a small phone), so the list never runs past it. */
const SHORT = "(max-height: 720px)";
function usePerPage(): number {
  const short = useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(SHORT);
      m.addEventListener("change", notify);
      return () => m.removeEventListener("change", notify);
    },
    () => window.matchMedia(SHORT).matches,
    () => false,
  );
  return short ? 3 : 5;
}

const TONE: Record<UpdateState, ChipTone> = { signed: "green", pending: "amber", overdue: "slate" };

const fromCents = (c: number) => (c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2));
const toCents = (v: string) => Math.max(0, Math.round((Number(v) || 0) * 100));
const money = (v: string) => {
  const [whole = "", ...rest] = v.replace(/[^0-9.]/g, "").split(".");
  return rest.length > 0 ? `${whole.slice(0, 5)}.${rest.join("").slice(0, 2)}` : whole.slice(0, 5);
};

function Box({ label, value, onChange, prefix }: { label: string; value: string; onChange: (v: string) => void; prefix?: string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block truncate text-[12px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{label}</span>
      <span className="flex h-11 items-center gap-1 rounded-[12px] border border-line bg-white px-3 focus-within:border-blue-600">
        {prefix ? <span className="text-[15px] font-semibold text-slate-400">{prefix}</span> : null}
        <input
          inputMode="decimal"
          value={value}
          aria-label={label}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] font-semibold tabular-nums text-ink outline-none"
        />
      </span>
    </label>
  );
}

function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  const disc =
    "inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center border border-line bg-white text-ink rounded-pill disabled:cursor-default disabled:opacity-30";
  return (
    <div className="mt-3 flex items-center justify-end gap-2">
      <button type="button" aria-label="Previous page" disabled={page === 0} onClick={() => onPage(page - 1)} className={disc}>
        <ChevronLeft size={16} />
      </button>
      <span className="text-[13px] font-bold text-slate-500">
        {page + 1} / {pages}
      </span>
      <button type="button" aria-label="Next page" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className={disc}>
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

/* The fields as typed, from a campaign's terms. */
function formOf(t: TermsNumbers | null | undefined): Record<string, string> {
  if (!t) return {};
  return {
    min: String(t.posts_per_day_min),
    max: String(t.posts_per_day_max),
    video: fromCents(t.video_post_cents),
    slide: fromCents(t.static_post_cents),
    ...Object.fromEntries(TYPE_RATES.map(([k]) => [k, t.type_rates?.[k] != null ? fromCents(t.type_rates[k]) : ""])),
    per1k: fromCents(t.cents_per_1k_views),
    cap: fromCents(t.view_pay_cap_cents),
    views: String(t.min_views),
  };
}

function summary(c: TermsChange): string {
  return c.lines.map((l) => (l.from ? `${l.label} ${l.from} to ${l.to}` : `${l.label} ${l.to ?? ""}`.trim())).join(", ");
}

export type PayView = View;

export function CompanyPay({
  companyId,
  preview,
  startView = "Pay",
  startOpen,
}: {
  companyId: string;
  /** Sample data (dev preview): nothing is loaded or saved. */
  preview?: CompanyPayData;
  /** The view and the dialog it opens on (dev preview). */
  startView?: View;
  startOpen?: "review" | "ask";
}) {
  const [data, setData] = useState<CompanyPayData | null>(preview ?? null);
  const [failed, setFailed] = useState<string | null>(null);
  const [view, setView] = useState<View>(startView);
  const [form, setForm] = useState<Record<string, string>>(() => formOf(preview?.terms));
  const [days, setDays] = useState<number[]>(preview?.terms?.post_days ?? []);
  const [extra, setExtra] = useState(preview?.terms?.extra_terms ?? "");
  const [review, setReview] = useState<TermsPreview | null>(startOpen === "review" ? PREVIEW_REVIEW : null);
  const [start, setStart] = useState(startOpen === "review" ? PREVIEW_REVIEW.starts_on : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [asked, setAsked] = useState(startOpen === "ask");
  const [reply, setReply] = useState("");
  const [page, setPage] = useState(0);
  const PER_PAGE = usePerPage();

  const fill = useCallback((d: CompanyPayData) => {
    setData(d);
    const t = d.terms;
    if (!t) return;
    setForm(formOf(t));
    setDays(t.post_days);
    setExtra(t.extra_terms ?? "");
  }, []);

  const load = useCallback(async () => {
    const r = await loadCompanyPay(companyId);
    if (r.ok) fill(r.data);
    else if (!reloadIfNotOps(r.error)) setFailed(r.error);
  }, [companyId, fill]);

  useEffect(() => {
    if (preview) return;
    let live = true;
    void loadCompanyPay(companyId).then((r) => {
      if (!live) return;
      if (r.ok) fill(r.data);
      else if (!reloadIfNotOps(r.error)) setFailed(r.error);
    });
    return () => {
      live = false;
    };
  }, [preview, companyId, fill]);

  if (failed) return <p className="m-0 text-[13.5px] font-semibold text-danger">{failed}</p>;
  if (!data) return <Card className="h-[220px] animate-pulse bg-fill-quiet">{null}</Card>;
  if (!data.terms || !data.listingId) {
    return <p className="m-0 text-[13.5px] font-semibold text-slate-400">No campaign yet.</p>;
  }

  const set = (k: string) => (v: string) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: k === "min" || k === "max" ? v.replace(/[^1-7]/g, "").slice(0, 1) : k === "views" ? v.replace(/[^0-9]/g, "").slice(0, 7) : money(v) }));
  };
  const lo = Math.min(7, Math.max(1, Number(form.min) || 1));
  const terms: TermsNumbers = {
    posts_per_day_min: lo,
    posts_per_day_max: Math.min(7, Math.max(lo, Number(form.max) || lo)),
    post_days: days.length > 0 ? [...days].sort((a, b) => a - b) : data.terms.post_days,
    video_post_cents: toCents(form.video ?? ""),
    static_post_cents: toCents(form.slide ?? ""),
    /* A kind left empty is paid the video rate. */
    type_rates: Object.fromEntries(TYPE_RATES.filter(([k]) => (form[k] ?? "").trim() !== "").map(([k]) => [k, toCents(form[k] ?? "")])),
    cents_per_1k_views: toCents(form.per1k ?? ""),
    view_pay_cap_cents: toCents(form.cap ?? ""),
    min_views: Number(form.views) || 0,
    extra_terms: extra.trim() || null,
  };

  const commit = async (startsOn: string | null) => {
    setBusy(true);
    setError(null);
    if (preview) {
      setBusy(false);
      setReview(null);
      setSaved(true);
      return;
    }
    const r = await saveCompanyPay({ companyId, listingId: data.listingId!, terms, startsOn, requestId: data.request?.id ?? null });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setReview(null);
    setSaved(true);
    await load();
    if (r.data.changed && startsOn) {
      setPage(0);
      setView("Signing");
    }
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    const p = preview
      ? ({ ok: true, data: PREVIEW_REVIEW } as const)
      : await previewCompanyPay(data.listingId!, terms);
    setBusy(false);
    if (!p.ok) {
      setError(p.error);
      return;
    }
    if (p.data.lines.length === 0) {
      setSaved(true);
      return;
    }
    if (p.data.creators === 0) {
      /* Nobody has signed yet: the campaign just takes the new terms. */
      await commit(null);
      return;
    }
    setStart(p.data.starts_on);
    setReview(p.data);
  };

  const decline = async () => {
    if (busy || !data.request) return;
    setBusy(true);
    setError(null);
    const r = preview ? ({ ok: true } as const) : await declinePayRequest({ companyId, requestId: data.request.id, reply: reply.trim() });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setAsked(false);
    setReply("");
    if (preview) setData({ ...data, request: null });
    else await load();
  };

  const progress = data.progress;
  const rows = view === "Signing" ? (progress?.creators ?? []) : data.history;
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const at = Math.min(page, pages - 1);
  const editing = view === "Pay" || view === "Posting";

  return (
    <div>
      {data.request ? (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setAsked(true);
          }}
          className="mb-3 flex w-full cursor-pointer items-center gap-3 rounded-[14px] border border-line bg-white px-4 py-2.5 text-left shadow-card"
        >
          <Chip tone="amber">Asked</Chip>
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{data.request.body}</span>
          <ChevronRight size={16} className="shrink-0 text-slate-400" />
        </button>
      ) : null}

      <Tabs
        tabs={VIEWS}
        active={view}
        onSelect={(v) => {
          setView(v);
          setPage(0);
        }}
        right={
          editing ? (
            <span className="flex items-center gap-2.5">
              {saved ? <span className="text-[13px] font-bold text-green">Saved</span> : null}
              <Pill size="sm" loading={busy && !review && !asked} onClick={() => void save()}>
                Save
              </Pill>
            </span>
          ) : null
        }
      />

      {view === "Pay" ? (
        <Card>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Box label="Video" prefix="$" value={form.video ?? ""} onChange={set("video")} />
            <Box label="Slideshow" prefix="$" value={form.slide ?? ""} onChange={set("slide")} />
            {TYPE_RATES.map(([k, name]) => (
              <Box key={k} label={name} prefix="$" value={form[k] ?? ""} onChange={set(k)} />
            ))}
            <Box label="Per 1,000 views" prefix="$" value={form.per1k ?? ""} onChange={set("per1k")} />
            <Box label="View pay cap" prefix="$" value={form.cap ?? ""} onChange={set("cap")} />
            <Box label="Views to get paid" value={form.views ?? ""} onChange={set("views")} />
          </div>
        </Card>
      ) : null}

      {view === "Posting" ? (
        <Card>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-[120px_120px_minmax(0,1fr)]">
            <Box label="Posts a day, least" value={form.min ?? ""} onChange={set("min")} />
            <Box label="Posts a day, most" value={form.max ?? ""} onChange={set("max")} />
            <div className="col-span-2 min-w-0 md:col-span-1">
              <span className="mb-1.5 block text-[12px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Post days</span>
              <div className="flex h-11 items-center gap-1">
                {WEEKDAYS.map((d, i) => {
                  const on = days.includes(i);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setSaved(false);
                        setDays((cur) => (cur.includes(i) ? (cur.length > 1 ? cur.filter((x) => x !== i) : cur) : [...cur, i]));
                      }}
                      className={`h-9 min-w-0 flex-1 cursor-pointer rounded-full border text-[12.5px] font-bold transition-colors md:max-w-[58px] ${
                        on ? "border-blue-600 bg-blue-600 text-white" : "border-line bg-white text-slate-500"
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <label className="mt-3 block">
            <span className="mb-1.5 block text-[12px] font-extrabold uppercase tracking-[0.06em] text-slate-400">Company terms</span>
            <textarea
              value={extra}
              maxLength={4000}
              aria-label="Company terms"
              onChange={(e) => {
                setSaved(false);
                setExtra(e.target.value);
              }}
              className="block h-[52px] w-full resize-none rounded-[12px] border border-line bg-white px-3 py-2.5 text-[14.5px] font-semibold text-ink outline-none focus:border-blue-600 [@media(min-height:720px)]:h-[92px]"
            />
          </label>
        </Card>
      ) : null}

      {editing && error && !review && !asked ? <div className="mt-3 text-[13px] font-semibold text-danger">{error}</div> : null}

      {view === "Signing" ? (
        progress ? (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2.5">
              <Chip tone="blue">Starts {shortDate(progress.change.starts_on)}</Chip>
              <Chip tone={signedCount(progress.creators) === progress.creators.length ? "green" : "amber"}>
                {signedCount(progress.creators)} of {progress.creators.length} signed
              </Chip>
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-slate-500">{summary(progress.change)}</span>
            </div>
            <Card pad={0} className="overflow-hidden">
              {progress.creators.length === 0 ? <p className="m-0 px-5 py-[22px] text-[13.5px] font-semibold text-slate-400">Nobody to sign.</p> : null}
              {progress.creators.slice(at * PER_PAGE, at * PER_PAGE + PER_PAGE).map((c) => (
                <div key={c.update_id} className="flex min-h-[60px] items-center gap-3.5 border-b border-line px-4 py-2.5 last:border-b-0 sm:px-5">
                  <Avatar name={c.name} size={34} />
                  <span className="min-w-0 flex-1 truncate text-[14.5px] font-bold text-ink">{c.name}</span>
                  <span className="text-[13px] font-semibold tabular-nums text-slate-400 max-sm:hidden">
                    {c.status === "signed" ? shortDate(c.signed_at) : `by ${shortDate(c.sign_by)}`}
                  </span>
                  <Chip tone={TONE[c.status]}>{UPDATE_LABEL[c.status]}</Chip>
                </div>
              ))}
            </Card>
            <Pager page={at} pages={pages} onPage={setPage} />
          </>
        ) : (
          <p className="m-0 text-[13.5px] font-semibold text-slate-400">No changes yet.</p>
        )
      ) : null}

      {view === "History" ? (
        <>
          <Card pad={0} className="overflow-hidden">
            {data.history.length === 0 ? <p className="m-0 px-5 py-[22px] text-[13.5px] font-semibold text-slate-400">No changes yet.</p> : null}
            {data.history.slice(at * PER_PAGE, at * PER_PAGE + PER_PAGE).map((c) => (
              <div key={c.id} className="flex min-h-[60px] items-center gap-3.5 border-b border-line px-4 py-2.5 last:border-b-0 sm:px-5">
                <span className="w-[52px] shrink-0 text-[13.5px] font-bold tabular-nums text-ink">{shortDate(c.created_at)}</span>
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-slate-500">{summary(c)}</span>
                <span className="text-[13px] font-semibold tabular-nums text-slate-400 max-sm:hidden">starts {shortDate(c.starts_on)}</span>
                <Chip tone={c.via === "noni" ? "blue" : "slate"}>{c.via === "noni" ? "Noni" : "Company"}</Chip>
              </div>
            ))}
          </Card>
          <Pager page={at} pages={pages} onPage={setPage} />
        </>
      ) : null}

      {review ? (
        <Modal title="New agreement" onClose={() => setReview(null)} width={520}>
          <TermsReview preview={review} start={start} onStart={setStart} busy={busy} error={error} onBack={() => setReview(null)} onConfirm={() => void commit(start)} />
        </Modal>
      ) : null}

      {asked && data.request ? (
        <Modal title="Pay request" onClose={() => setAsked(false)} width={480}>
          <p className="m-0 mb-4 whitespace-pre-wrap break-words text-[14.5px] font-semibold leading-[1.5] text-ink">{data.request.body}</p>
          <Field label="Reply" optional value={reply} onChange={(e) => setReply(e.target.value.slice(0, 1000))} />
          {error ? <div className="mt-3 text-[13px] font-semibold text-danger">{error}</div> : null}
          <div className="mt-5 flex justify-end gap-2">
            <Pill variant="quiet" onClick={() => setAsked(false)}>
              Close
            </Pill>
            <Pill variant="danger" loading={busy} onClick={() => void decline()}>
              Decline
            </Pill>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

/* What the review step shows in the dev preview. */
const PREVIEW_REVIEW: TermsPreview = {
  lines: [
    { key: "video", label: "A video", from: "$10", to: "$0", worse: true },
    { key: "slideshow", label: "A slideshow", from: "$5", to: "$0", worse: true },
    { key: "views", label: "Per 1,000 views", from: "$1", to: "$3", worse: false },
    { key: "cap", label: "Most view pay a post", from: "$300", to: "$500", worse: false },
  ],
  worse: true,
  creators: 6,
  today: "2026-12-05",
  min_start: "2026-12-12",
  max_start: "2027-03-05",
  starts_on: "2026-12-12",
  sign_by: "2026-12-12",
};
