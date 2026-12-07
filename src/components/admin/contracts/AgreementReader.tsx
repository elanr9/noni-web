"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { saveListing } from "@/app/manager/market/actions";
import { previewTerms } from "@/app/manager/market/terms-actions";
import { Pill } from "@/components/kit";
import { shortDate } from "@/lib/pay-changes";

/* The agreement every creator signs, read on the whole screen: the sections
   down the side, one on the page at a time, so nothing scrolls and each part
   can be read on its own. A long section runs over two pages. The last entry
   is the company's own terms, written here. */

export type BaseAgreement = { listingId: string; title: string; body: string; extraTerms: string };

type Page = { name: string; text: string; part: string };

/** A page holds about this much text, so it fits a phone without scrolling. */
const PAGE_CHARS = 620;

function pagesOf(body: string): Page[] {
  const sections: { name: string; lines: string[] }[] = [];
  for (const para of body.trim().split(/\n{2,}/)) {
    const m = para.match(/^(\d+\. [^.\n]{2,40})\.\s*([\s\S]*)$/);
    if (m) sections.push({ name: m[1], lines: m[2].split("\n") });
    else if (sections.length) sections[sections.length - 1].lines.push("", ...para.split("\n"));
    else sections.push({ name: "Who signs", lines: para.split("\n") });
  }
  const pages: Page[] = [];
  for (const s of sections) {
    /* Split on lines first, then on sentences, never mid sentence. */
    const bits = s.lines.flatMap((line) => (line.length > PAGE_CHARS ? line.split(/(?<=\.)\s+/) : [line]));
    const chunks: string[] = [];
    let now = "";
    for (const bit of bits) {
      const joined = now ? `${now}${bit.length && now.endsWith(".") && !now.endsWith("\n") && bits.includes(bit) && !s.lines.includes(bit) ? " " : "\n"}${bit}` : bit;
      if (now && joined.length > PAGE_CHARS) {
        chunks.push(now);
        now = bit;
      } else now = joined;
    }
    if (now.trim()) chunks.push(now);
    chunks.forEach((text, i) => pages.push({ name: s.name, text: text.trim(), part: chunks.length > 1 ? `${i + 1} of ${chunks.length}` : "" }));
  }
  return pages;
}

export function AgreementReader({ agreement, onClose }: { agreement: BaseAgreement; onClose: () => void }) {
  const [body, setBody] = useState(agreement.body);
  const pages = useMemo(() => pagesOf(body), [body]);
  /* One more entry after the sections: the company's own terms. */
  const [at, setAt] = useState(0);
  const own = at >= pages.length;
  const page = own ? null : pages[at];
  const total = pages.length + 1;

  const [extra, setExtra] = useState(agreement.extraTerms);
  const [saved, setSaved] = useState(agreement.extraTerms);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /* Creators already signed: saving sends them a new agreement from this day. */
  const [resign, setResign] = useState<{ creators: number; startsOn: string } | null>(null);

  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      const typing = (e.target as HTMLElement | null)?.tagName === "TEXTAREA";
      if (typing) return;
      if (e.key === "ArrowRight") setAt((n) => Math.min(total - 1, n + 1));
      if (e.key === "ArrowLeft") setAt((n) => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, total]);

  const save = async (startsOn?: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNote(null);
    const patch = { extra_terms: extra.trim() };
    if (!startsOn) {
      const p = await previewTerms(agreement.listingId, patch);
      if (p.ok && p.data.lines.length > 0 && p.data.creators > 0) {
        setBusy(false);
        setResign({ creators: p.data.creators, startsOn: p.data.starts_on });
        return;
      }
    }
    const r = await saveListing(agreement.listingId, { ...patch, ...(startsOn ? { terms_start: startsOn } : {}) } as never);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setResign(null);
    setSaved(extra.trim());
    setExtra(extra.trim());
    setBody(r.data.contract_body);
    setNote("Saved");
  };

  if (!mounted) return null;

  /* The section list: each section once, whatever pages it runs over. */
  const names = pages.reduce<{ name: string; first: number }[]>((list, p, i) => (list.some((s) => s.name === p.name) ? list : [...list, { name: p.name, first: i }]), []);
  const navDisc =
    "inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink disabled:cursor-default disabled:opacity-30";

  return createPortal(
    <div className="fixed inset-0 z-[120] flex h-dvh flex-col overflow-hidden bg-white font-ops animate-om-fade">
      <header className="flex h-[68px] shrink-0 items-center gap-3 border-b border-line px-5 sm:px-8">
        <span className="min-w-0 flex-1 truncate text-[19px] font-bold tracking-[-0.4px] text-ink">{agreement.title || "Creator agreement"}</span>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-none bg-fill-quiet text-slate-500 hover:text-ink"
        >
          <X size={18} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav className="hidden min-h-0 w-[300px] shrink-0 flex-col justify-center gap-0.5 overflow-hidden border-r border-line px-4 py-2 lg:flex">
          {names.map((s) => {
            const on = !own && page?.name === s.name;
            return (
              <button
                key={s.name}
                type="button"
                onClick={() => setAt(s.first)}
                className={`min-h-0 flex-[0_1_34px] cursor-pointer truncate rounded-[10px] border-none px-3 text-left text-[14px] font-bold leading-none ${on ? "bg-blue-100 text-blue-700" : "bg-transparent text-slate-500 hover:text-ink"}`}
              >
                {s.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setAt(pages.length)}
            className={`min-h-0 flex-[0_1_34px] cursor-pointer truncate rounded-[10px] border-none px-3 text-left text-[14px] font-bold leading-none ${own ? "bg-blue-100 text-blue-700" : "bg-transparent text-slate-500 hover:text-ink"}`}
          >
            Your own terms
          </button>
        </nav>

        <main className="flex min-w-0 flex-1 flex-col items-center justify-center px-6 sm:px-10">
          <div key={at} className="flex w-full max-w-[680px] flex-col gap-5 animate-om-fade">
            <h1 className="display m-0 text-[30px] font-bold leading-[1.1] tracking-[-0.9px] text-ink sm:text-[38px]">
              {own ? "Your own terms" : page!.name}
            </h1>
            {own ? (
              <>
                <textarea
                  value={extra}
                  onChange={(e) => {
                    setExtra(e.target.value.slice(0, 4000));
                    setNote(null);
                    setResign(null);
                  }}
                  rows={7}
                  placeholder="Anything your creators also agree to"
                  className="w-full resize-none rounded-[18px] border-[1.5px] border-line bg-white p-4 text-[16.5px] font-medium leading-[1.6] text-ink outline-none placeholder:text-slate-400 focus:border-blue-500"
                />
                <div className="flex flex-wrap items-center gap-3">
                  {resign ? (
                    <>
                      <Pill loading={busy} onClick={() => void save(resign.startsOn)}>
                        Send new agreement
                      </Pill>
                      <span className="text-[14px] font-bold text-slate-500">
                        {resign.creators} {resign.creators === 1 ? "creator signs" : "creators sign"} again, starts {shortDate(resign.startsOn)}
                      </span>
                    </>
                  ) : (
                    <Pill loading={busy} disabled={extra.trim() === saved.trim()} onClick={() => void save()}>
                      Save
                    </Pill>
                  )}
                  {note ? <span className="text-[14px] font-bold text-green">{note}</span> : null}
                  {error ? <span className="text-[14px] font-bold text-danger">{error}</span> : null}
                </div>
              </>
            ) : (
              <p className="m-0 whitespace-pre-line text-[16.5px] font-medium leading-[1.7] text-ink sm:text-[18px]">{page!.text}</p>
            )}
          </div>
        </main>
      </div>

      <footer className="flex h-[76px] shrink-0 items-center justify-center gap-4 border-t border-line px-5">
        <button type="button" aria-label="Previous" disabled={at === 0} onClick={() => setAt(at - 1)} className={navDisc}>
          <ChevronLeft size={18} />
        </button>
        <span className="min-w-[120px] text-center text-[14px] font-bold tabular-nums text-slate-500">
          {at + 1} of {total}
          {page?.part ? ` · part ${page.part}` : ""}
        </span>
        <button type="button" aria-label="Next" disabled={at >= total - 1} onClick={() => setAt(at + 1)} className={navDisc}>
          <ChevronRight size={18} />
        </button>
      </footer>
    </div>,
    document.body,
  );
}
