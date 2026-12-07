"use client";

import { Check, Radar } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { ScoutRun } from "@/lib/scout";

/* A search in progress: the whole board is this, until the search is done.
   A slow sweep, the stage it is on in plain words, the term being searched
   right now, and three counts that climb. Everything fades or glides;
   nothing pops, and no creator is shown until the list is ready, so they
   arrive together instead of flickering in one by one. */

const STAGES = [
  { short: "Search", title: "Searching TikTok and Instagram" },
  { short: "Profiles", title: "Reading profiles" },
  { short: "Videos", title: "Watching videos" },
] as const;

function stageOf(r: ScoutRun): number {
  if (r.status === "planning" || r.status === "searching") return 0;
  if (r.status === "enriching") return 1;
  return 2;
}

function Count({ value, label }: { value: number; label: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      setShown(Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span className="flex min-w-0 max-w-[140px] flex-1 flex-col items-center gap-0.5 animate-om-fade">
      <span className="text-[26px] font-bold leading-none tabular-nums tracking-[-0.6px] text-ink sm:text-[32px]">{shown.toLocaleString()}</span>
      <span className="text-[12.5px] font-semibold text-slate-400">{label}</span>
    </span>
  );
}

export function ScoutSearching({ run, accent, found }: { run: ScoutRun; accent: string; /** Matches already in hand for this search. */ found: number }) {
  const stage = stageOf(run);
  const terms = [
    ...new Set([
      ...(run.plan.account_queries ?? []),
      ...(run.plan.tiktok_queries ?? []),
      ...(run.plan.tiktok_hashtags ?? []).map((h) => `#${h}`),
      ...(run.plan.instagram_hashtags ?? []).map((h) => `#${h}`),
    ]),
  ];
  /* The term on screen changes every couple of seconds, crossfading. */
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (terms.length < 2) return;
    const t = window.setInterval(() => setAt((n) => n + 1), 2200);
    return () => window.clearInterval(t);
  }, [terms.length]);
  const term = terms.length ? terms[at % terms.length] : "";
  const counts = [
    { label: "Posts read", value: run.counts.posts ?? 0 },
    { label: "Accounts", value: run.counts.accounts ?? 0 },
    { label: "Matches", value: Math.max(run.counts.matches ?? 0, found) },
  ].filter((c) => c.value > 0);

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-5 rounded-[24px] border border-line bg-white px-5 py-5 animate-om-fade">
      <style>{`
        @keyframes scout-sweep { to { transform: rotate(360deg); } }
        @keyframes scout-ring { 0% { transform: scale(.55); opacity: .5 } 100% { transform: scale(1); opacity: 0 } }
        @keyframes scout-glide { 0% { transform: translateX(-100%) } 100% { transform: translateX(250%) } }
        @keyframes scout-dot { 0%, 20% { opacity: 0 } 40%, 80% { opacity: 1 } 100% { opacity: 0 } }
        @keyframes scout-term { 0% { opacity: 0; transform: translateY(6px) } 12%, 88% { opacity: 1; transform: none } 100% { opacity: 0; transform: translateY(-6px) } }
        @media (prefers-reduced-motion: reduce) { .scout-motion { animation: none !important; } }
      `}</style>

      <div className="relative h-[112px] w-[112px] shrink-0">
        {[0, 1.2, 2.4].map((d) => (
          <span
            key={d}
            className="scout-motion absolute inset-0 rounded-full border-2"
            style={{ borderColor: accent, animation: `scout-ring 3.6s ${d}s linear infinite both` }}
          />
        ))}
        <span
          className="scout-motion absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, color-mix(in srgb, ${accent} 34%, transparent) 70deg, transparent 72deg)`,
            animation: "scout-sweep 2.8s linear infinite",
          }}
        />
        <span
          className="absolute left-1/2 top-1/2 inline-flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: accent }}
        >
          <Radar size={26} strokeWidth={2.2} />
        </span>
      </div>

      <div className="flex min-h-[64px] flex-col items-center gap-1.5 text-center">
        <p key={stage} className="m-0 text-[22px] font-bold tracking-[-0.5px] text-ink animate-om-fade sm:text-[26px]">
          {STAGES[stage].title}
          {/* . .. ... in a fixed width, so the words never shift. */}
          <span className="inline-block w-[1.2em] text-left" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span key={i} className="scout-motion" style={{ animation: `scout-dot 1.5s ${i * 0.25}s infinite both` }}>
                .
              </span>
            ))}
          </span>
        </p>
        {stage === 0 && term ? (
          <p
            key={term}
            className="scout-motion m-0 max-w-full truncate text-[15px] font-semibold text-slate-400"
            style={{ animation: "scout-term 2.2s ease both" }}
          >
            {term}
          </p>
        ) : null}
      </div>

      <div className="flex w-full max-w-[420px] gap-2">
        {STAGES.map((s, i) => (
          <span key={s.short} className="flex min-w-0 flex-1 flex-col items-center gap-2">
            <span className="h-1.5 w-full overflow-hidden rounded-full bg-line">
              {i === stage ? (
                /* The stage in hand: a soft band gliding along, since how far
                   along it is cannot be known. */
                <span
                  className="scout-motion block h-full w-2/5 rounded-full"
                  style={{ backgroundColor: accent, animation: "scout-glide 1.8s ease-in-out infinite" }}
                />
              ) : (
                <span
                  className="block h-full rounded-full transition-[width] duration-700 ease-out"
                  style={{ width: i < stage ? "100%" : "0%", backgroundColor: "#22C55E" }}
                />
              )}
            </span>
            <span className={`inline-flex items-center gap-1 text-[12.5px] font-bold ${i <= stage ? "text-ink" : "text-slate-400"}`}>
              {i < stage ? <Check size={12} strokeWidth={3.2} className="text-green" /> : null}
              {s.short}
            </span>
          </span>
        ))}
      </div>

      {/* A count shows once there is something to count, so the row never
          sits at zero. */}
      <div className="flex h-[52px] w-full max-w-[420px] items-start justify-center">
        {counts.map((c) => (
          <Count key={c.label} value={c.value} label={c.label} />
        ))}
      </div>

      <p className="m-0 text-center text-[13.5px] font-semibold text-slate-400">This takes a few minutes. You can leave, it keeps going.</p>
    </div>
  );
}
