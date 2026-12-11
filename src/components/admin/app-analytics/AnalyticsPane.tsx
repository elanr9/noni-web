"use client";

/* Analytics pane, as in the app (AnalyticsPane.tsx): span pills, then one
   card with the numbers that matter (views, revenue, sign ups), each a switch
   for its line on the one big chart, and the TikTok against Instagram split.
   Pointing at the chart reads any day; a click pins it. Under it the top
   posts of the span, or of the pinned day, whenever they were posted. Posts
   only ever show views. The pane fits the screen: the chart takes the height
   the rest leaves. */

import { Check, Plus, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import type { AADay, AAPost } from "@/lib/admin/app-analytics-types";

import { MetricChart } from "./MetricChart";
import { Card, Pager, PillTabs, PlatformSplit, Poster, openPost, useKeyedPage, useSize } from "./parts";
import {
  C,
  EASE,
  SHADOW_RAISED,
  SPANS,
  bucketsFor,
  changeOf,
  firstDate,
  gainedBetween,
  metricsFor,
  sumOf,
  windowFor,
  type Metric,
  type MetricKey,
  type Platform,
  type Span,
} from "./series";

const TOP_MAX = 24;
const GAP = 8;

function MetricTab({ m, on, value, change, onPress }: { m: Metric; on: boolean; value: string; change: number | null; onPress: () => void }) {
  const up = change != null && change > 0;
  const mark = (
    <span
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-[background-color,box-shadow] duration-200"
      style={on ? { background: m.color } : { background: C.card, boxShadow: SHADOW_RAISED }}
    >
      {on ? <Check size={13} strokeWidth={3.4} color="#fff" /> : <Plus size={13} strokeWidth={3.4} color={m.color} />}
    </span>
  );
  const delta =
    change != null ? (
      <>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden style={{ transform: up ? undefined : "rotate(180deg)" }}>
          <path d="M5 1.5 L8.5 6 H6 V8.5 H4 V6 H1.5 Z" fill="currentColor" />
        </svg>
        {Math.abs(change) > 999 ? "999+" : Math.abs(change)}%
      </>
    ) : null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={m.label}
      onClick={onPress}
      className="min-w-0 flex-1 cursor-pointer rounded-xl py-2 pl-3 pr-2 text-left transition-[background-color] duration-200 min-[1150px]:flex min-[1150px]:h-11 min-[1150px]:items-center min-[1150px]:gap-2.5 min-[1150px]:py-0 min-[1150px]:pl-3 min-[1150px]:pr-3.5"
      style={{ background: on ? m.tint : C.grey1, transitionTimingFunction: EASE }}
    >
      {/* A laptop has the width for one line, so the height goes to the chart. */}
      <span className="hidden min-[1150px]:flex">{mark}</span>
      <span className="hidden min-w-0 flex-1 truncate text-[14px] font-semibold min-[1150px]:block" style={{ color: on ? C.ink : C.grey4 }}>
        {m.label}
      </span>
      <span className="hidden shrink-0 items-center gap-px text-[12px] font-bold tabular-nums min-[1380px]:flex" style={{ color: up ? C.green : C.grey4 }}>
        {delta}
      </span>
      <span className="hidden shrink-0 text-[20px] font-extrabold tabular-nums min-[1150px]:block" style={{ letterSpacing: -0.4, color: C.ink }}>
        {value}
      </span>

      {/* A phone stacks them. */}
      <span className="flex items-center gap-1 min-[1150px]:hidden">
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold" style={{ color: on ? C.ink : C.grey4 }}>
          {m.label}
        </span>
        {mark}
      </span>
      <span className="mt-0.5 block truncate text-[22px] font-extrabold leading-[26px] tabular-nums min-[1150px]:hidden" style={{ letterSpacing: -0.6, color: C.ink }}>
        {value}
      </span>
      <span className="flex h-3.5 items-center gap-px text-[11px] font-bold leading-[14px] tabular-nums min-[1150px]:hidden" style={{ color: up ? C.green : C.grey4 }}>
        {delta}
      </span>
    </button>
  );
}

export function AnalyticsPane({ today, days, posts, view, spanSlot }: { today: string; days: AADay[]; posts: AAPost[]; view: { sales: boolean; signups: boolean; spend: boolean }; /** Where the range pills sit on a laptop: beside the page tabs, so the numbers keep the whole row. */ spanSlot?: HTMLElement | null }) {
  const [span, setSpan] = useState<Span>("30d");
  const [picked, setPicked] = useState<MetricKey[]>(["views"]);
  const [sel, setSel] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [platform, setPlatform] = useState<Platform>("all");
  const [stripRef, strip] = useSize<HTMLDivElement>();

  const metrics = useMemo(() => metricsFor(view, platform), [view, platform]);
  const shown = useMemo(() => {
    const on = metrics.filter((m) => picked.includes(m.key));
    return on.length ? on : metrics.slice(0, 1);
  }, [metrics, picked]);
  const toggle = (key: MetricKey) => {
    const on = shown.map((m) => m.key);
    if (!on.includes(key)) setPicked([...on, key]);
    else if (on.length > 1) setPicked(on.filter((k) => k !== key));
  };

  const since = useMemo(() => firstDate(days, posts, today), [days, posts, today]);
  const win = useMemo(() => windowFor(span, since, today), [span, since, today]);
  const buckets = useMemo(() => bucketsFor(win.from, win.to, days, posts), [win, days, posts]);
  const before = useMemo(() => (win.prevFrom ? bucketsFor(win.prevFrom, win.from, days, posts) : null), [win, days, posts]);
  const cursor = hover ?? sel;
  const at = cursor != null ? (buckets[cursor] ?? null) : null;
  const pinned = sel != null ? (buckets[sel] ?? null) : null;
  /* The strip follows the pinned day (a hover only reads numbers), a beat behind. */
  const topAt = useDeferredValue(pinned);
  const top = useMemo(() => {
    const from = topAt ? topAt.from : win.from;
    const to = topAt ? topAt.to : win.to;
    return posts
      .map((p) => ({ p, views: gainedBetween(p, from, to, platform) }))
      .filter((r) => r.views > 0)
      .sort((a, b) => b.views - a.views)
      .slice(0, TOP_MAX);
  }, [posts, win, platform, topAt]);

  const [page, setPage] = useKeyedPage(`${span}:${platform}:${topAt?.from ?? ""}`);

  const igViews = at ? at.igViews : buckets.reduce((n, b) => n + b.igViews, 0);
  const allViews = at ? at.views : buckets.reduce((n, b) => n + b.views, 0);

  const series = useMemo(() => shown.map((m) => ({ key: m.key, values: buckets.map(m.of), color: m.color, format: m.format })), [buckets, shown]);
  const labels = useMemo(() => buckets.map((b) => b.label), [buckets]);

  /* Posters. Under the chart (a phone, a narrow window) they are one row sized to the strip's height. Beside the chart
     (a laptop) the strip is tall: a grid, two across, stretched so whole rows fill it; one post alone fills the rail. */
  const rail = strip.h > strip.w;
  let cols: number;
  let rows: number;
  let posterW: number;
  let posterH: number;
  if (rail) {
    cols = top.length <= 1 || strip.w < 230 ? 1 : 2;
    posterW = Math.floor((strip.w - GAP * (cols - 1)) / cols);
    rows = Math.max(1, Math.floor((strip.h + GAP) / (Math.round(posterW * 1.45) + GAP)));
    posterH = Math.min(Math.round(posterW * 1.78), Math.floor((strip.h - GAP * (rows - 1)) / rows));
    if (cols === 1) posterW = Math.min(posterW, Math.round(posterH / 1.45));
  } else {
    rows = 1;
    posterH = Math.max(90, strip.h);
    cols = Math.max(1, Math.floor((strip.w + GAP) / (Math.round(posterH / 1.3) + GAP)));
    /* Stretched so the row fills the card edge to edge. */
    posterW = Math.floor((strip.w - GAP * (cols - 1)) / cols);
  }
  const perPage = cols * rows;
  const pages = Math.max(1, Math.ceil(top.length / perPage));
  const safePage = Math.min(page, pages - 1);
  const slice = top.slice(safePage * perPage, safePage * perPage + perPage);

  const spans = (
    <PillTabs
      items={SPANS}
      value={span}
      onChange={(s) => {
        setSpan(s);
        setSel(null);
        setHover(null);
      }}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col min-[1150px]:flex-row min-[1150px]:gap-3">
      {/* A phone has the range on its own row; a laptop puts it beside the numbers so the chart gets the height. */}
      <div className="mb-2.5 shrink-0 min-[1150px]:hidden">{spans}</div>

      <Card className="flex min-h-0 flex-[1_1_0] flex-col p-2 md:p-2.5">
        <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
          {metrics.map((m) => (
            <MetricTab
              key={m.key}
              m={m}
              on={shown.includes(m)}
              value={m.format(at ? m.of(at) : sumOf(buckets, m))}
              change={at || !before ? null : changeOf(sumOf(buckets, m), sumOf(before, m))}
              onPress={() => toggle(m.key)}
            />
          ))}
          {spanSlot ? createPortal(spans, spanSlot) : null}
        </div>
        <div className="min-h-[140px] flex-1 px-1.5 pt-1 md:px-3">
          <MetricChart
            series={series}
            labels={labels}
            sel={sel}
            hover={hover}
            onSel={setSel}
            onHover={setHover}
            pickable={span !== "all"}
            k={`${span}:${shown.map((m) => m.key).join("+")}:${shown.some((m) => m.key === "views") ? platform : ""}`}
          />
        </div>
        <div className="shrink-0 px-0.5 pt-1.5">
          <PlatformSplit
            tiktok={allViews - igViews}
            instagram={igViews}
            picked={platform}
            onPick={(p) => {
              setPlatform(p);
              if (p !== "all" && !shown.some((m) => m.key === "views")) setPicked([...shown.map((m) => m.key), "views"]);
            }}
          />
        </div>
      </Card>

      {/* Under the chart on a phone; a laptop has the width to stand it beside the chart, with room for real posters. */}
      <Card className="mt-2.5 flex h-[clamp(150px,24%,220px)] shrink-0 flex-col overflow-hidden px-3.5 pb-3 md:px-4 min-[1150px]:mt-0 min-[1150px]:h-auto min-[1150px]:w-[clamp(250px,24%,380px)] min-[1150px]:pb-4">
        <div className="flex h-10 shrink-0 items-center justify-between">
          <div className="flex min-w-0 items-center gap-2">
            <span className="text-[17px] font-extrabold" style={{ letterSpacing: -0.2, color: C.ink }}>
              Top posts
            </span>
            {pinned ? (
              <button
                type="button"
                onClick={() => setSel(null)}
                aria-label={`${pinned.label}, clear`}
                className="flex h-6 cursor-pointer items-center gap-[3px] rounded-full pl-2.5 pr-[7px] text-[13px] font-bold tabular-nums text-white"
                style={{ background: C.blue }}
              >
                {pinned.label}
                <X size={14} strokeWidth={3} />
              </button>
            ) : null}
          </div>
          <Pager page={safePage} pages={pages} onPage={setPage} />
        </div>
        <div ref={stripRef} className="min-h-0 flex-1">
          {top.length === 0 ? (
            <div className="flex h-full items-center justify-center text-[14px] font-medium" style={{ color: C.grey4 }}>
              No posts
            </div>
          ) : strip.w > 0 ? (
            <div key={`${span}:${platform}:${topAt?.from ?? ""}:${safePage}`} className="flex animate-om-fade flex-wrap content-start justify-center" style={{ gap: GAP }}>
              {slice.map(({ p, views }, i) => (
                <Poster key={p.id} post={p} width={posterW} height={posterH} radius={rail ? 14 : 10} views={views} rank={safePage * perPage + i + 1} onOpen={() => openPost(p)} />
              ))}
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
