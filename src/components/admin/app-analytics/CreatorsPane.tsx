"use client";

/* Creators pane, as the app's Creators tab for a campaign manager
   (ProgressPane.tsx): is every creator sending the posts a day the campaign
   asks for. One card a creator, the ones who need a look first: a ring for
   each day of the week and the week's count. A day opens that day's posts.
   The cards page instead of scrolling. */

import { ChevronLeft, ChevronRight, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import type { AAProgressCreator, AAProgressPost } from "@/lib/admin/app-analytics-types";

import { Avatar, Pager, Thumb, useKeyedPage, useSize } from "./parts";
import { firstWeek, teamToday, teamTotal, teamWeeks, type CreatorWeek, type DayCell, type DayStatus } from "./progress";
import { C, SHADOW_CARD, fmt, gradientFor, shortDate, weekday } from "./series";

const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const CARD_H = 148;
const GAP = 12;
const BLUE_SOFT = "#BFE4FA";

function Ring({ count, target, status, size = 38, stroke = 4 }: { count: number; target: number; status: DayStatus; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const part = Math.min(1, count / Math.max(1, target));
  const full = status === "done";
  const short = status === "missed" || status === "part";
  const quiet = status === "ahead" || status === "off";
  /* Today, still open, wears a fuller blue track: it is the one to act on. */
  const track = full ? C.blue : short ? C.pinkTint : quiet ? C.grey2 : status === "open" && count === 0 ? BLUE_SOFT : C.blueTint;
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill={full ? C.blue : "none"} stroke={track} strokeWidth={stroke} />
        {!full && part > 0 ? (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.blue} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${round * part} ${round}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : null}
      </svg>
      {quiet && count === 0 ? null : (
        <span
          className="absolute inset-0 flex items-center justify-center font-extrabold tabular-nums"
          style={{ fontSize: Math.round(size * 0.38), color: full ? "#fff" : status === "missed" ? C.pink : count ? C.ink : status === "open" ? C.blueDeep : C.grey3 }}
        >
          {count}
        </span>
      )}
    </span>
  );
}

function warmingLabel(endsAt: string): string {
  const h = Math.max(1, Math.ceil((Date.parse(endsAt) - Date.now()) / 3_600_000));
  return `Warming up, ${h}h left`;
}

function CreatorCard({ row, onDay }: { row: CreatorWeek; onDay: (row: CreatorWeek, cell: DayCell) => void }) {
  const c = row.creator;
  return (
    <div className="flex flex-col rounded-2xl bg-white px-4 pb-3.5 pt-3.5" style={{ height: CARD_H, boxShadow: SHADOW_CARD }}>
      <Link href={`/admin/team/${c.id}`} className="group flex h-11 shrink-0 items-center gap-3">
        <Avatar name={c.name} photo={c.photo} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-bold leading-5 group-hover:underline" style={{ letterSpacing: -0.2, color: C.ink }}>
            {c.name}
          </span>
          <span className="block truncate text-[13px] font-medium leading-[18px]" style={{ color: C.grey4 }}>
            {[c.handle, c.views > 0 ? `${fmt(c.views)} views` : null].filter(Boolean).join(" · ")}
          </span>
        </span>
        {c.phase === "posting" ? (
          <span className="flex shrink-0 flex-col items-end">
            <span className="text-[18px] font-extrabold leading-5 tabular-nums" style={{ letterSpacing: -0.2, color: C.ink }}>
              {row.done}
              <span style={{ color: C.grey4, fontWeight: 600 }}>/{row.target}</span>
            </span>
            <span className="text-[13px] leading-[17px]" style={row.behind ? { color: C.pink, fontWeight: 700 } : { color: C.grey4, fontWeight: 500 }}>
              {row.behind ? `${row.behind} behind` : "posts"}
            </span>
          </span>
        ) : null}
      </Link>
      {c.phase === "posting" ? (
        <div className="mt-auto flex">
          {row.days.map((cell, i) => {
            const isToday = row.today !== null && cell.day === row.today.day;
            const closed = cell.status === "ahead" || cell.status === "off";
            return (
              <button
                key={cell.day}
                type="button"
                disabled={closed}
                aria-label={`${NAMES[i]}, ${cell.count} of ${cell.target}`}
                onClick={() => onDay(row, cell)}
                className="flex flex-1 flex-col items-center gap-1.5 rounded-xl py-1 transition-colors duration-150 enabled:cursor-pointer enabled:hover:bg-[#F2F3F5]"
              >
                <Ring count={cell.count} target={cell.target || 1} status={cell.status} />
                <span className="text-[12px] leading-[14px]" style={{ fontWeight: isToday ? 800 : 600, color: isToday ? C.ink : C.grey3 }}>
                  {LETTERS[i]}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-1 items-center">
          <span
            className="flex h-8 items-center rounded-full px-3.5 text-[13.5px] font-bold"
            style={c.phase === "warming" ? { background: "#FDF0E1", color: "#C46A12" } : { background: C.grey1, color: C.grey4 }}
          >
            {c.phase === "warming" && c.warmupEndsAt ? warmingLabel(c.warmupEndsAt) : "Setting up"}
          </span>
        </div>
      )}
    </div>
  );
}

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function DayTile({ p }: { p: AAProgressPost }) {
  const label = p.state === "Posted" ? "Live" : p.state === "Approved" && p.publishAt ? "Scheduled" : p.state;
  const body = (
    <>
      <span className="relative block overflow-hidden rounded-xl" style={{ aspectRatio: "3 / 4", background: gradientFor(p.title) }}>
        <Thumb thumb={p.thumb} />
        <span className="absolute bottom-1.5 left-1.5 flex h-5 items-center rounded-full px-2 text-[12px] font-bold text-white" style={{ background: "rgba(0,0,0,0.5)" }}>
          {label}
        </span>
      </span>
      <span className="mt-1.5 block h-[17px] text-center text-[13px] font-semibold leading-[17px] tabular-nums" style={{ color: C.grey4 }}>
        {p.state === "Approved" && p.publishAt ? clock(p.publishAt) : ""}
      </span>
    </>
  );
  return p.url ? (
    <a href={p.url} target="_blank" rel="noopener noreferrer" title={p.title} className="block w-[132px] shrink-0">
      {body}
    </a>
  ) : (
    <div title={p.title} className="w-[132px] shrink-0">
      {body}
    </div>
  );
}

function DayDialog({ row, cell, onClose }: { row: CreatorWeek; cell: DayCell; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const first = row.creator.name.trim().split(/\s+/)[0] || "Creator";
  const isToday = row.today !== null && cell.day === row.today.day;
  const posts = cell.posts.slice(0, 3);
  const empty = Math.max(0, Math.min(3, cell.target) - posts.length);
  /* On the page itself, so it covers the sidebar too (the dashboard frame would hold a fixed box inside it). */
  return createPortal(
    <div className="fixed inset-0 z-50 flex animate-om-fade items-center justify-center p-4" style={{ background: "rgba(17,17,20,0.32)" }} onMouseDown={onClose}>
      <div role="dialog" aria-modal className="rounded-3xl bg-white p-5" style={{ boxShadow: "0 24px 60px rgba(16,24,40,0.24)" }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center gap-6">
          <span className="flex-1 text-[20px] font-extrabold" style={{ letterSpacing: -0.3, color: C.ink }}>
            {first} · {isToday ? "Today" : `${NAMES[weekday(cell.day)]}, ${shortDate(cell.day)}`}
          </span>
          <button type="button" aria-label="Close" onClick={onClose} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full" style={{ background: C.grey1, color: C.ink }}>
            <X size={16} strokeWidth={2.6} />
          </button>
        </div>
        <div className="flex gap-2.5">
          {posts.map((p) => (
            <DayTile key={p.id} p={p} />
          ))}
          {/* What the day still asked for, as empty frames. */}
          {Array.from({ length: empty }, (_, i) => (
            <div key={i} className="w-[132px] shrink-0">
              <div className="flex items-center justify-center rounded-xl text-[13px] font-semibold" style={{ aspectRatio: "3 / 4", border: `1.5px dashed ${C.grey2}`, color: C.grey3 }}>
                {cell.status === "open" ? "Not sent" : "Missed"}
              </div>
              <span className="mt-1.5 block h-[17px]" />
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function CreatorsPane({ today, creators, posts }: { today: string; creators: AAProgressCreator[]; posts: AAProgressPost[] }) {
  const [week, setWeek] = useState(0);
  const [page, setPage] = useKeyedPage(String(week));
  const [open, setOpen] = useState<{ row: CreatorWeek; cell: DayCell } | null>(null);
  const [boxRef, box] = useSize<HTMLDivElement>();

  const rows = useMemo(() => teamWeeks(creators, posts, week), [creators, posts, week]);
  const min = useMemo(() => firstWeek(creators, posts, today), [creators, posts, today]);
  const count = useMemo(() => {
    const t = week === 0 ? teamToday(rows) : null;
    if (t && t.target > 0) return `${t.count} of ${t.target} today`;
    const w = teamTotal(rows);
    return w.target > 0 ? `${w.done} of ${w.target} posts` : "";
  }, [rows, week]);

  const cols = box.w >= 1080 ? 3 : box.w >= 680 ? 2 : 1;
  const per = Math.max(1, Math.floor((box.h + GAP) / (CARD_H + GAP))) * cols;
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const p = Math.min(page, pages - 1);
  const slice = rows.slice(p * per, p * per + per);

  const arrow = (on: boolean) => ({ background: on ? C.card : "transparent", color: on ? C.ink : C.grey3, boxShadow: on ? "0 1px 3px rgba(16,24,40,0.12)" : "none", cursor: on ? "pointer" : "default" });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex h-10 shrink-0 items-center gap-2.5">
        <span className="text-[20px] font-extrabold tabular-nums" style={{ letterSpacing: -0.3, color: C.ink }}>
          Week {week - min + 1}
        </span>
        <button type="button" aria-label="Week before" disabled={week <= min} onClick={() => setWeek(week - 1)} className="flex h-8 w-8 items-center justify-center rounded-full" style={arrow(week > min)}>
          <ChevronLeft size={17} strokeWidth={2.6} />
        </button>
        <button type="button" aria-label="Week after" disabled={week >= 0} onClick={() => setWeek(week + 1)} className="flex h-8 w-8 items-center justify-center rounded-full" style={arrow(week < 0)}>
          <ChevronRight size={17} strokeWidth={2.6} />
        </button>
        <span className="ml-1 hidden text-[14px] font-semibold tabular-nums sm:inline" style={{ color: C.grey4 }}>
          {count}
        </span>
        <div className="ml-auto flex items-center gap-3">
          <Pager page={p} pages={pages} onPage={setPage} label={`${p * per + 1} to ${Math.min(rows.length, p * per + per)} of ${rows.length}`} />
          <Link href="/admin/scout" aria-label="Find creators" className="flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-bold" style={{ background: C.blueTint, color: C.blueDeep }}>
            <UserPlus size={16} strokeWidth={2.6} />
            <span className="hidden sm:inline">Find creators</span>
          </Link>
        </div>
      </div>
      <div ref={boxRef} className="min-h-0 flex-1">
        {rows.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[17px] font-semibold" style={{ color: C.ink }}>
            No creators yet
          </div>
        ) : box.h > 0 ? (
          <div key={`${week}:${p}`} className="grid animate-om-fade" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: GAP }}>
            {slice.map((row) => (
              <CreatorCard key={row.creator.id} row={row} onDay={(r, cell) => setOpen({ row: r, cell })} />
            ))}
          </div>
        ) : null}
      </div>
      {open ? <DayDialog row={open.row} cell={open.cell} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
