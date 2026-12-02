"use client";

/* Posts pane, as in the app (PostsPane.tsx): what is showing on the left
   (post count over its views; in calendar mode the month over both), the
   grid / calendar toggle and the filter button on the right; in calendar
   mode the week card; then the matching posts as a grid. The grid pages
   instead of scrolling. Filter: sort, format, and a creator list that
   searches once it is long. */

import { CalendarDays, Check, ChevronLeft, ChevronRight, LayoutGrid, Search, SlidersHorizontal, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import type { AACreator, AAPost } from "@/lib/admin/app-analytics-types";

import { Avatar, Pager, Poster, Seg, openPost, useKeyedPage, useSize } from "./parts";
import { C, EASE, MONTHS, SHADOW_CARD, SHADOW_RAISED, fmt, monthOf, shiftDay, weekday } from "./series";

type Mode = "list" | "cal";
type Sort = "views" | "new" | "old";
type Format = "all" | "video" | "photo_carousel";

const SORTS: readonly { key: Sort; label: string }[] = [
  { key: "views", label: "Most views" },
  { key: "new", label: "Newest" },
  { key: "old", label: "Oldest" },
];
const FORMATS: readonly { key: Format; label: string }[] = [
  { key: "all", label: "All" },
  { key: "video", label: "Video" },
  { key: "photo_carousel", label: "Carousel" },
];
const HOT_VIEWS = 20000;
const GAP = 8;
const RATIO = 4 / 3;
const SEARCH_FROM = 8;
const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

function WeekCard({
  today,
  week,
  onWeek,
  selected,
  onSelect,
  marks,
}: {
  today: string;
  week: number;
  onWeek: (w: number) => void;
  selected: string | null;
  onSelect: (d: string | null) => void;
  marks: (d: string) => { count: number; hot: boolean };
}) {
  const start = shiftDay(shiftDay(today, -weekday(today)), week * 7);
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
  const arrow = (on: boolean) => ({ color: on ? C.ink : C.grey3, cursor: on ? "pointer" : "default" });
  return (
    <div className="flex items-center gap-1 rounded-2xl bg-white px-1.5 py-2" style={{ boxShadow: SHADOW_CARD }}>
      <button type="button" aria-label="Last week" disabled={week <= -10} onClick={() => onWeek(week - 1)} className="flex h-9 w-8 items-center justify-center" style={arrow(week > -10)}>
        <ChevronLeft size={20} strokeWidth={2.4} />
      </button>
      <div className="grid flex-1 grid-cols-7">
        {days.map((d, i) => {
          const isToday = d === today;
          const future = d > today;
          const on = selected === d;
          const m = marks(d);
          return (
            <button key={d} type="button" onClick={() => onSelect(on ? null : d)} className="flex cursor-pointer flex-col items-center gap-0.5" aria-pressed={on}>
              <span className="text-[11px] font-bold" style={{ color: C.grey3 }}>
                {LETTERS[i]}
              </span>
              <span
                className="flex h-[34px] w-[34px] items-center justify-center rounded-full text-[16px] tabular-nums transition-[background-color,box-shadow] duration-200"
                style={{
                  background: isToday ? C.blue : on ? C.grey1 : "transparent",
                  boxShadow: on && !isToday ? `inset 0 0 0 1.5px ${C.ink}` : "none",
                  color: isToday ? "#fff" : future ? C.grey3 : C.ink,
                  fontWeight: isToday || on ? 700 : 500,
                }}
              >
                {Number(d.slice(8))}
              </span>
              <span className="flex h-[7px] items-center">
                <span
                  className="rounded-full"
                  style={{ width: m.hot ? 7 : 5, height: m.hot ? 7 : 5, background: m.count ? (m.hot ? C.green : C.grey3) : "transparent" }}
                />
              </span>
            </button>
          );
        })}
      </div>
      <button type="button" aria-label="Next week" disabled={week >= 0} onClick={() => onWeek(week + 1)} className="flex h-9 w-8 items-center justify-center" style={arrow(week < 0)}>
        <ChevronRight size={20} strokeWidth={2.4} />
      </button>
    </div>
  );
}

function FilterPanel({
  open,
  onClose,
  sort,
  setSort,
  format,
  setFormat,
  creatorId,
  setCreatorId,
  roster,
  count,
  onReset,
  active,
}: {
  open: boolean;
  onClose: () => void;
  sort: Sort;
  setSort: (s: Sort) => void;
  format: Format;
  setFormat: (f: Format) => void;
  creatorId: string | null;
  setCreatorId: (id: string | null) => void;
  roster: { c: AACreator; n: number }[];
  count: number;
  onReset: () => void;
  active: number;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useKeyedPage(q);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("mousedown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("mousedown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open, onClose]);
  if (!open) return null;
  const needle = q.trim().toLowerCase();
  const list = needle ? roster.filter((r) => r.c.name.toLowerCase().includes(needle)) : roster;
  const PER = 5;
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const p = Math.min(page, pages - 1);
  return (
    <div
      ref={panel}
      className="absolute right-0 top-12 z-30 w-[min(360px,calc(100vw-32px))] rounded-[20px] bg-white p-4 animate-om-fade"
      style={{ boxShadow: "0 12px 40px rgba(16,24,40,0.18), 0 2px 6px rgba(16,24,40,0.06)" }}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[17px] font-extrabold" style={{ color: C.ink }}>
          Filter
        </span>
        <button type="button" aria-label="Close" onClick={onClose} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full" style={{ background: C.grey1, color: C.ink }}>
          <X size={16} strokeWidth={2.6} />
        </button>
      </div>
      <div className="mb-1.5 text-[12px] font-bold uppercase tracking-[0.6px]" style={{ color: C.grey4 }}>
        Sort
      </div>
      <div className="mb-4">
        <Seg options={SORTS} value={sort} onChange={setSort} />
      </div>
      <div className="mb-1.5 text-[12px] font-bold uppercase tracking-[0.6px]" style={{ color: C.grey4 }}>
        Format
      </div>
      <div className="mb-4 flex gap-2">
        {FORMATS.map((f) => {
          const on = format === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFormat(f.key)}
              className="h-9 cursor-pointer rounded-full px-4 text-[14px] transition-colors duration-200"
              style={{ background: on ? C.blue : C.grey1, color: on ? "#fff" : C.ink, fontWeight: on ? 700 : 600 }}
            >
              {f.label}
            </button>
          );
        })}
      </div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[12px] font-bold uppercase tracking-[0.6px]" style={{ color: C.grey4 }}>
          Creator
        </span>
        <Pager page={p} pages={pages} onPage={setPage} />
      </div>
      {roster.length >= SEARCH_FROM ? (
        <div className="mb-1 flex h-10 items-center gap-2 rounded-full px-3.5" style={{ background: C.grey1 }}>
          <Search size={17} color={C.grey3} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-10 flex-1 bg-transparent text-[15px] outline-none" style={{ color: C.ink }} />
        </div>
      ) : null}
      <div style={{ height: PER * 44 }}>
        {list.slice(p * PER, p * PER + PER).map(({ c, n }) => {
          const on = creatorId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCreatorId(on ? null : c.id)}
              className="flex h-11 w-full cursor-pointer items-center gap-3 text-left"
            >
              <Avatar name={c.name} size={32} />
              <span className="flex-1 truncate text-[15px] font-semibold" style={{ color: on ? C.blueDeep : C.ink }}>
                {c.name}
              </span>
              <span className="text-[13px] tabular-nums" style={{ color: C.grey4 }}>
                {n}
              </span>
              <span className="flex w-5 justify-center">{on ? <Check size={19} strokeWidth={3} color={C.blue} /> : null}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex gap-2">
        {active ? (
          <button type="button" onClick={onReset} className="h-11 flex-1 cursor-pointer rounded-full text-[15px] font-bold" style={{ background: C.grey1, color: C.ink }}>
            Reset
          </button>
        ) : null}
        <button type="button" onClick={onClose} className="h-11 flex-[2] cursor-pointer rounded-full text-[15px] font-bold text-white" style={{ background: C.blue }}>
          Show {count.toLocaleString("en-US")}
        </button>
      </div>
    </div>
  );
}

export function PostsPane({ today, posts, creators }: { today: string; posts: AAPost[]; creators: AACreator[] }) {
  const [mode, setMode] = useState<Mode>("list");
  const [week, setWeek] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const [filt, setFilt] = useState(false);
  const [creatorId, setCreatorId] = useState<string | null>(null);
  const [format, setFormat] = useState<Format>("all");
  const [sort, setSort] = useState<Sort>("views");
  const [gridRef, grid] = useSize<HTMLDivElement>();

  const active = (creatorId ? 1 : 0) + (format !== "all" ? 1 : 0) + (sort !== "views" ? 1 : 0);
  const filtered = useMemo(() => posts.filter((p) => (!creatorId || p.creatorId === creatorId) && (format === "all" || p.format === format)), [posts, creatorId, format]);
  const weekStart = shiftDay(shiftDay(today, -weekday(today)), week * 7);
  const list = useMemo(() => {
    const end = shiftDay(weekStart, 7);
    const base = mode === "cal" ? filtered.filter((p) => (day ? p.day === day : p.day >= weekStart && p.day < end)) : filtered;
    return base.slice().sort((a, b) => (sort === "views" ? b.views - a.views : sort === "new" ? (a.day < b.day ? 1 : -1) : a.day < b.day ? -1 : 1));
  }, [filtered, mode, day, weekStart, sort]);
  const views = useMemo(() => list.reduce((n, p) => n + p.views, 0), [list]);
  const shown = useDeferredValue(list);
  const [page, setPage] = useKeyedPage(`${mode}:${week}:${day ?? ""}:${sort}:${format}:${creatorId ?? ""}`);

  const roster = useMemo(() => {
    const count = new Map<string, number>();
    for (const p of posts) if (p.creatorId) count.set(p.creatorId, (count.get(p.creatorId) ?? 0) + 1);
    return creators.map((c) => ({ c, n: count.get(c.id) ?? 0 })).sort((a, b) => b.n - a.n || a.c.name.localeCompare(b.c.name));
  }, [posts, creators]);

  /* Tiles: about 132px wide on a laptop, three across a phone, as many rows as fit. */
  /* The column count that fits the most tiles in the space (never under 3
     across, never narrower than 104px), so the grid fills it. */
  let cols = 3;
  let rows = 1;
  for (let c = 3, best = -1; c <= 14; c++) {
    const w = (grid.w - GAP * (c - 1)) / c;
    if (w < 104 && c > 3) break;
    const r = Math.max(1, Math.floor((grid.h + GAP) / (Math.round(w * RATIO) + GAP)));
    if (c * r > best) {
      best = c * r;
      cols = c;
      rows = r;
    }
  }
  const tileW = Math.floor((grid.w - GAP * (cols - 1)) / cols);
  const tileH = Math.round(tileW * RATIO);
  const per = cols * rows;
  const pages = Math.max(1, Math.ceil(shown.length / per));
  const p = Math.min(page, pages - 1);
  const slice = shown.slice(p * per, p * per + per);

  const month = monthOf(day ?? shiftDay(weekStart, 3));
  const count = `${list.length.toLocaleString("en-US")} ${list.length === 1 ? "post" : "posts"}`;
  const empty = mode === "cal" ? (day ? "No posts this day" : "No posts this week") : "No posts";
  const toggleBtn = (on: boolean) => ({ background: on ? C.card : "transparent", color: on ? C.ink : C.grey4, boxShadow: on ? "0 1px 3px rgba(16,24,40,0.12)" : "none" });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative mb-3 flex shrink-0 items-center gap-2.5 pl-0.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[18px] font-bold leading-6" style={{ letterSpacing: -0.3, color: C.ink }}>
            {mode === "cal" ? (
              <>
                <span className="sm:hidden">{`${MONTHS[month.month].slice(0, 3)} ${month.year}`}</span>
                <span className="hidden sm:inline">{`${MONTHS[month.month]} ${month.year}`}</span>
              </>
            ) : (
              count
            )}
          </div>
          <div className="truncate text-[13px] font-semibold leading-[18px]" style={{ color: C.grey4 }}>
            {mode === "cal" ? `${count}, ${fmt(views)} views` : `${fmt(views)} views`}
          </div>
        </div>
        <Pager page={p} pages={pages} onPage={setPage} />
        <div className="flex h-10 rounded-full p-[3px]" style={{ background: C.grey1 }}>
          <button type="button" aria-label="All posts" onClick={() => setMode("list")} className="flex w-10 cursor-pointer items-center justify-center rounded-full transition-colors duration-200" style={toggleBtn(mode === "list")}>
            <LayoutGrid size={18} strokeWidth={2.3} />
          </button>
          <button type="button" aria-label="Calendar" onClick={() => setMode("cal")} className="flex w-10 cursor-pointer items-center justify-center rounded-full transition-colors duration-200" style={toggleBtn(mode === "cal")}>
            <CalendarDays size={18} strokeWidth={2.3} />
          </button>
        </div>
        <button
          type="button"
          onClick={() => setFilt((v) => !v)}
          aria-label="Filter"
          className="relative flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[14px] font-bold"
          style={{ background: active ? C.blueTint : C.card, color: active ? C.blueDeep : C.ink, boxShadow: active ? "none" : SHADOW_RAISED }}
        >
          <SlidersHorizontal size={16} strokeWidth={2.4} />
          <span className="hidden sm:inline">Filter</span>
          {active ? (
            <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-extrabold text-white" style={{ background: C.blue }}>
              {active}
            </span>
          ) : null}
        </button>
        <FilterPanel
          open={filt}
          onClose={() => setFilt(false)}
          sort={sort}
          setSort={setSort}
          format={format}
          setFormat={setFormat}
          creatorId={creatorId}
          setCreatorId={setCreatorId}
          roster={roster}
          count={list.length}
          active={active}
          onReset={() => {
            setCreatorId(null);
            setFormat("all");
            setSort("views");
          }}
        />
      </div>
      {mode === "cal" ? (
        <div className="mb-3 shrink-0">
          <WeekCard
            today={today}
            week={week}
            onWeek={(w) => {
              setWeek(w);
              setDay(null);
            }}
            selected={day}
            onSelect={setDay}
            marks={(d) => {
              const ps = filtered.filter((x) => x.day === d);
              return { count: ps.length, hot: ps.some((x) => x.views > HOT_VIEWS) };
            }}
          />
        </div>
      ) : null}
      <div ref={gridRef} className="min-h-0 flex-1">
        {shown.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[15px] font-semibold" style={{ color: C.grey4 }}>
            {empty}
          </div>
        ) : grid.w > 0 && grid.h > 0 ? (
          <div
            key={`${p}:${sort}:${format}:${creatorId ?? ""}:${mode}:${week}:${day ?? ""}`}
            className="grid animate-om-fade"
            style={{ gridTemplateColumns: `repeat(${cols}, ${tileW}px)`, gap: GAP, transitionTimingFunction: EASE }}
          >
            {slice.map((post) => (
              <Poster key={post.id} post={post} width={tileW} height={tileH} radius={12} views={post.views} tag={!creatorId} onOpen={() => openPost(post)} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
