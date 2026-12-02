/* Company Analytics as the app shows it (noni lib/analytics-api.ts,
   fetchCompanyAnalytics + buildCompanyAnalytics): the same rows, the same
   running-high views, the same day feed, so the website and the phone read
   the same numbers. Days are the company's calendar days (settings.timezone,
   Chicago when unset, as the reminder pushes use). */

import { cache } from "react";

import { createServiceClient } from "@/lib/supabase/service";

import { shiftDay, type AACreator, type AADay, type AAPost, type AppAnalytics } from "./app-analytics-types";

export type { AACreator, AADay, AAPost, AppAnalytics };

type Snap = { views: number | null; likes: number | null; saves: number | null; comments: number | null; shares: number | null; fetched_at: string | null };

type PostRow = {
  id: string;
  platform: string | null;
  post_url: string | null;
  posted_at: string | null;
  status: string | null;
  assignment_id: string | null;
  task_id: string | null;
  assignments: {
    company_id: string | null;
    creator_id: string | null;
    briefs: { title: string | null; format: string | null; hook: string | null } | null;
    profiles: { full_name: string | null } | null;
  } | null;
  content_tasks: {
    company_id: string | null;
    title: string | null;
    format: string | null;
    hook: string | null;
    assigned_to: string | null;
  } | null;
  post_metrics: Snap[];
};

type ConversionRow = { creator_id: string | null; day: string; new_accounts: number | null; sales_cents: number | null };

const WINDOW_DAYS = 84;
const PAGE = 500;

function dayFormatter(tz: string): (t: number) => string {
  let f: Intl.DateTimeFormat;
  try {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  } catch {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
  }
  return (t: number) => f.format(new Date(t));
}

async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) {
      console.error("[app-analytics] query failed", error);
      return rows;
    }
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
}

/** Views gained per day from cumulative snapshots, each row on its own running high. */
function gained(series: { t: number; v: number }[], key: (t: number) => string, into: Map<string, number>): void {
  let high = 0;
  for (const s of series) {
    if (s.v <= high) continue;
    const k = key(s.t);
    into.set(k, (into.get(k) ?? 0) + s.v - high);
    high = s.v;
  }
}

async function fetchAppAnalytics(companyId: string): Promise<AppAnalytics> {
  const supabase = createServiceClient();
  const [companyRes, postRows, conversionRows, ledgerRows, campaignsRes, billingRes, sourceRes, rosterRes] = await Promise.all([
    supabase.from("companies").select("settings").eq("id", companyId).maybeSingle(),
    allRows<PostRow>((from, to) =>
      supabase
        .from("posts")
        .select(
          `id, platform, post_url, posted_at, status, assignment_id, task_id,
           assignments:assignment_id!inner ( company_id, creator_id, briefs:brief_id ( title, format, hook ), profiles:creator_id ( full_name ) ),
           post_metrics ( views, likes, saves, comments, shares, fetched_at )`,
        )
        .eq("assignments.company_id", companyId)
        .neq("status", "failed")
        .order("id")
        .range(from, to),
    ),
    allRows<ConversionRow>((from, to) =>
      supabase
        .from("conversion_daily")
        .select("id, creator_id, day, new_accounts, sales_cents")
        .eq("company_id", companyId)
        .order("day")
        .order("id")
        .range(from, to),
    ),
    allRows<{ post_id: string | null; amount_cents: number }>((from, to) =>
      supabase
        .from("wallet_ledger")
        .select("id, post_id, amount_cents")
        .eq("company_id", companyId)
        .eq("kind", "bounty_credit")
        .order("id")
        .range(from, to),
    ),
    supabase.from("campaigns").select("starts_on, created_at").eq("company_id", companyId),
    supabase.from("company_billing").select("stripe_connected_at").eq("company_id", companyId).maybeSingle(),
    supabase.from("company_signup_sources").select("last_event_at").eq("company_id", companyId).maybeSingle(),
    supabase.from("company_roster").select("id, full_name, member_role").eq("company_id", companyId).eq("member_role", "creator"),
  ]);

  const settings = (companyRes.data?.settings ?? {}) as { timezone?: string };
  const key = dayFormatter(settings.timezone?.trim() || "America/Chicago");
  const now = Date.now();
  const today = key(now);

  const rows = postRows.filter((r) => r.assignments?.company_id === companyId && r.posted_at);

  /* Sign ups and sales count from the first post (or first campaign). */
  let firstPostDay: string | null = null;
  for (const r of rows) {
    const d = key(Date.parse(r.posted_at as string));
    if (firstPostDay === null || d < firstPostDay) firstPostDay = d;
  }
  if (firstPostDay === null) {
    for (const c of (campaignsRes.data ?? []) as { starts_on: string | null; created_at: string | null }[]) {
      const d = c.starts_on ?? c.created_at?.slice(0, 10) ?? null;
      if (d && (firstPostDay === null || d < firstPostDay)) firstPostDay = d;
    }
  }
  const conversions = conversionRows.filter((r) => r.creator_id === null && firstPostDay !== null && r.day >= firstPostDay);

  const earned = new Map<string, number>();
  for (const e of ledgerRows) if (e.post_id) earned.set(e.post_id, (earned.get(e.post_id) ?? 0) + e.amount_cents);

  const groups = new Map<string, PostRow[]>();
  for (const r of rows) {
    const k = r.assignment_id ?? r.task_id ?? r.id;
    const list = groups.get(k) ?? [];
    list.push(r);
    groups.set(k, list);
  }

  const allGained = new Map<string, number>();
  const igGained = new Map<string, number>();
  const posts: AAPost[] = [];
  for (const [id, group] of groups) {
    const first = group[0];
    const brief = first.assignments?.briefs;
    let day = "9999-12-31";
    let url: string | null = null;
    let tiktokViews = 0;
    let instagramViews = 0;
    let likes = 0;
    let comments = 0;
    let shares = 0;
    let saves = 0;
    let earnedCents = 0;
    const daily: Record<string, [number, number]> = {};
    for (const r of group) {
      const d = key(Date.parse(r.posted_at as string));
      if (d < day) day = d;
      if (!url && r.post_url) url = r.post_url;
      earnedCents += earned.get(r.id) ?? 0;
      const snaps = r.post_metrics
        .filter((s) => s.fetched_at !== null)
        .sort((a, b) => Date.parse(a.fetched_at as string) - Date.parse(b.fetched_at as string));
      const series = snaps.map((s) => ({ t: Date.parse(s.fetched_at as string), v: s.views ?? 0 }));
      const ig = r.platform === "instagram";
      const mine = new Map<string, number>();
      gained(series, key, mine);
      for (const [k, v] of mine) {
        const on = (daily[k] ??= [0, 0]);
        on[0] += v;
        if (ig) on[1] += v;
        allGained.set(k, (allGained.get(k) ?? 0) + v);
        if (ig) igGained.set(k, (igGained.get(k) ?? 0) + v);
      }
      const high = series.reduce((h, s) => Math.max(h, s.v), 0);
      if (ig) instagramViews += high;
      else tiktokViews += high;
      const last = snaps[snaps.length - 1];
      likes += last?.likes ?? 0;
      comments += last?.comments ?? 0;
      shares += last?.shares ?? 0;
      saves += last?.saves ?? 0;
    }
    posts.push({
      id,
      title: brief?.title ?? "Post",
      hook: brief?.hook ?? null,
      creatorId: first.assignments?.creator_id ?? null,
      creatorName: first.assignments?.profiles?.full_name ?? "Creator",
      format: brief?.format === "photo_carousel" ? "photo_carousel" : "video",
      day,
      views: tiktokViews + instagramViews,
      tiktokViews,
      instagramViews,
      likes,
      comments,
      shares,
      saves,
      earnedCents,
      url,
      daily,
    });
  }
  /* Live posts only, never after today, newest first. */
  const live = posts.filter((p) => p.day <= today).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));

  const convByDay = new Map<string, ConversionRow>();
  for (const c of conversions) convByDay.set(c.day, c);

  let firstKey = shiftDay(today, -(WINDOW_DAYS - 1));
  for (const k of allGained.keys()) if (k < firstKey) firstKey = k;
  for (const p of live) if (p.day < firstKey) firstKey = p.day;
  for (const c of conversions) if (c.day < firstKey) firstKey = c.day;

  const days: AADay[] = [];
  for (let d = firstKey; d <= today; d = shiftDay(d, 1)) {
    const c = convByDay.get(d);
    days.push({
      day: d,
      views: allGained.get(d) ?? 0,
      instagramViews: igGained.get(d) ?? 0,
      signups: c?.new_accounts ?? 0,
      salesCents: c?.sales_cents ?? 0,
    });
    if (days.length > 4000) break;
  }

  const byCreator = new Map<string, { views: number; posts: number }>();
  for (const p of live) {
    if (!p.creatorId) continue;
    const c = byCreator.get(p.creatorId) ?? { views: 0, posts: 0 };
    c.views += p.views;
    c.posts += 1;
    byCreator.set(p.creatorId, c);
  }
  const creators: AACreator[] = ((rosterRes.data ?? []) as { id: string | null; full_name: string | null }[])
    .filter((r): r is { id: string; full_name: string | null } => !!r.id)
    .map((r) => ({
      id: r.id,
      name: r.full_name?.trim() || "Creator",
      views: byCreator.get(r.id)?.views ?? 0,
      posts: byCreator.get(r.id)?.posts ?? 0,
    }));

  const salesOn = Boolean((billingRes.data as { stripe_connected_at?: string | null } | null)?.stripe_connected_at);
  const tracking = Boolean((sourceRes.data as { last_event_at?: string | null } | null)?.last_event_at);

  return { today, days, posts: live, creators, sales: salesOn, signups: salesOn || tracking };
}

export const getAppAnalytics = cache(fetchAppAnalytics);
