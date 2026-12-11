/* Is a creator keeping up with the posts a day their campaign asks for. Ported
   from the app (noni lib/post-progress.ts) so the website's Creators tab and
   the phone's show the same numbers. One week at a time, a cell per day: what
   they sent against what was due. Days are YYYY-MM-DD keys. */

import { shiftDay, type AAProgressCreator, type AAProgressPost } from "@/lib/admin/app-analytics-types";

import { weekday } from "./series";

/**
 * done    met the day's posts
 * part    a past day that fell short, with something sent
 * missed  a past day with nothing sent
 * open    today, still short (there is time)
 * ahead   a day still to come
 * off     nothing was due: before the creator started, or a day the campaign does not post
 */
export type DayStatus = "done" | "part" | "missed" | "open" | "ahead" | "off";

export type DayCell = { day: string; status: DayStatus; count: number; target: number; posts: AAProgressPost[] };

export type CreatorWeek = {
  creator: AAProgressCreator;
  days: DayCell[];
  /** Posts sent this week that count toward what was owed. */
  done: number;
  target: number;
  /** Posts missing from days already over. Today is never behind. */
  behind: number;
  today: DayCell | null;
};

/** The Sunday that starts the week `key` is in. */
export function sundayOf(key: string): string {
  return shiftDay(key, -weekday(key));
}

function weekOf(c: AAProgressCreator, posts: AAProgressPost[], week: number): CreatorWeek {
  const now = c.today;
  const goal = Math.max(1, Math.round(c.perDay));
  const on = new Set(c.postDays);
  let first: string | null = null;
  const byDay = new Map<string, AAProgressPost[]>();
  for (const p of posts) {
    if (!first || p.day < first) first = p.day;
    const list = byDay.get(p.day);
    if (list) list.push(p);
    else byDay.set(p.day, [p]);
  }
  /* A creator who sent a post before their start date has started: the date is the latest posts become due, never a wait. */
  const from = c.startDate ? (first && first < c.startDate ? first : c.startDate) : first && first < now ? first : now;
  const start = shiftDay(sundayOf(now), week * 7);
  const days: DayCell[] = [];
  let done = 0;
  let target = 0;
  let behind = 0;
  let today: DayCell | null = null;
  for (let i = 0; i < 7; i++) {
    const day = shiftDay(start, i);
    const list = byDay.get(day) ?? [];
    const count = list.length;
    const due = day >= from && on.has(weekday(day)) ? goal : 0;
    let status: DayStatus;
    if (count >= goal) status = "done";
    else if (day > now) status = due ? "ahead" : "off";
    else if (!due) status = count ? "done" : "off";
    else if (day === now) status = "open";
    else status = count ? "part" : "missed";
    const cell: DayCell = { day, status, count, target: due, posts: list };
    days.push(cell);
    done += Math.min(count, due);
    target += due;
    if (due && day < now) behind += Math.max(0, goal - count);
    if (day === now) today = cell;
  }
  return { creator: c, days, done, target, behind, today };
}

/** Every creator's week, the ones who need a look first: most behind, then least sent today, then name. Still setting up go last. */
export function teamWeeks(creators: AAProgressCreator[], posts: AAProgressPost[], week: number): CreatorWeek[] {
  const by = new Map<string, AAProgressPost[]>();
  for (const p of posts) {
    const list = by.get(p.creatorId);
    if (list) list.push(p);
    else by.set(p.creatorId, [p]);
  }
  const order = { posting: 0, warming: 1, setup: 2 } as const;
  return creators
    .map((c) => weekOf(c, by.get(c.id) ?? [], week))
    .sort(
      (a, b) =>
        order[a.creator.phase] - order[b.creator.phase] ||
        b.behind - a.behind ||
        (a.today?.count ?? 0) - (b.today?.count ?? 0) ||
        a.creator.name.localeCompare(b.creator.name),
    );
}

/** The team's posts sent and due today (creators with posts due only). */
export function teamToday(rows: CreatorWeek[]): { count: number; target: number } {
  let count = 0;
  let target = 0;
  for (const r of rows) {
    if (r.creator.phase !== "posting" || !r.today?.target) continue;
    count += Math.min(r.today.count, r.today.target);
    target += r.today.target;
  }
  return { count, target };
}

export function teamTotal(rows: CreatorWeek[]): { done: number; target: number } {
  let done = 0;
  let target = 0;
  for (const r of rows) {
    if (r.creator.phase !== "posting") continue;
    done += r.done;
    target += r.target;
  }
  return { done, target };
}

/** Weeks back the company goes: the week its first creator started or first post was sent. Nothing comes before Week 1. */
export function firstWeek(creators: AAProgressCreator[], posts: AAProgressPost[], today: string): number {
  let first: string | null = null;
  for (const c of creators) if (c.startDate && (!first || c.startDate < first)) first = c.startDate;
  for (const p of posts) if (!first || p.day < first) first = p.day;
  if (!first || first > today) return 0;
  const a = sundayOf(first);
  const b = sundayOf(today);
  let weeks = 0;
  for (let d = a; d < b && weeks < 520; d = shiftDay(d, 7)) weeks += 1;
  return -weeks;
}
