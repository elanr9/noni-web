/* Company Analytics as the app shows it (noni lib/analytics-api.ts,
   fetchCompanyAnalytics + buildCompanyAnalytics): the same rows, the same
   running-high views, the same day feed, so the website and the phone read
   the same numbers. Days are the company's calendar days (settings.timezone,
   Chicago when unset, as the reminder pushes use). */

import { cache } from "react";

import { createServiceClient } from "@/lib/supabase/service";

import { shiftDay, type AACreator, type AADay, type AAPost, type AAProgressCreator, type AAProgressPost, type AAThumb, type AppAnalytics } from "./app-analytics-types";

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

type AssignmentRow = {
  id: string;
  creator_id: string | null;
  status: string | null;
  scheduled_date: string | null;
  post_day: string | null;
  publish_at: string | null;
  briefs: { title: string | null; format: string | null } | null;
  submissions: { render_status: string | null; video_path: string | null; segment_paths: string[] | null; created_at: string | null } | null;
};

type RosterRow = { id: string | null; full_name: string | null; avatar_path: string | null; member_role: string | null; can_create: boolean | null };

/** A company with no campaign card yet still expects 2 a day (as the app and the reminders do). */
const DEFAULT_PER_DAY = 2;
const SENT_STATE: Record<string, AAProgressPost["state"]> = { submitted: "Waiting", approved: "Approved", posted: "Posted" };

/** The file a post's picture comes from: the finished video or first slide, else the first clip. */
function mediaOf(sub: AssignmentRow["submissions"]): string | null {
  if (!sub) return null;
  if (sub.render_status === "ready") return sub.video_path;
  return sub.segment_paths?.[0] ?? sub.video_path;
}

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
  /* Tables newer than the generated types are read through this. */
  const loose = supabase as unknown as { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => any } } }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const [companyRes, postRows, conversionRows, ledgerRows, campaignsRes, billingRes, sourceRes, rosterRes, assignmentRows, accountsRes, warmupsRes, listingsRes, startsRes, signedRes] = await Promise.all([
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
    supabase.from("company_roster").select("id, full_name, avatar_path, member_role, can_create").eq("company_id", companyId).or("member_role.eq.creator,can_create.eq.true").order("full_name"),
    allRows<AssignmentRow>((from, to) =>
      loose
        .from("assignments")
        .select("id, creator_id, status, scheduled_date, post_day, publish_at, briefs:brief_id ( title, format ), submissions:submission_id ( render_status, video_path, segment_paths, created_at )")
        .eq("company_id", companyId)
        .order("id")
        .range(from, to),
    ),
    supabase.from("creator_accounts").select("creator_id, tiktok_handle, instagram_handle, status").eq("company_id", companyId),
    loose.from("creator_warmups").select("creator_id, ends_at").eq("company_id", companyId).gt("ends_at", new Date().toISOString()) as PromiseLike<{ data: { creator_id: string; ends_at: string }[] | null }>,
    loose.from("marketplace_listings").select("posts_per_day_min, post_days, status, updated_at").eq("company_id", companyId) as PromiseLike<{ data: { posts_per_day_min: number | null; post_days: number[] | null; status: string; updated_at: string }[] | null }>,
    loose.from("marketplace_applications").select("creator_id, start_date").eq("company_id", companyId).eq("status", "accepted").not("start_date", "is", null) as PromiseLike<{ data: { creator_id: string; start_date: string }[] | null }>,
    loose.from("signed_agreements").select("creator_id, pay_terms, signed_at").eq("company_id", companyId).is("ended_at", null).order("signed_at", { ascending: true }) as PromiseLike<{ data: { creator_id: string; pay_terms: unknown }[] | null }>,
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
      thumb: null,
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
  const roster = ((rosterRes.data ?? []) as RosterRow[]).filter((r): r is RosterRow & { id: string } => !!r.id);

  /* The Creators tab, as the app's (noni lib/v2-posts.ts and post-progress.ts): every post a creator sent, on the day it counts toward. */
  const zonesRes = roster.length ? await supabase.from("profiles").select("id, timezone").in("id", roster.map((r) => r.id)) : { data: [] };
  const keyOf = new Map<string, (t: number) => string>();
  for (const z of (zonesRes.data ?? []) as { id: string; timezone: string | null }[]) if (z.timezone) keyOf.set(z.id, dayFormatter(z.timezone));
  const liveIds = new Set(live.map((p) => p.id));
  const liveUrl = new Map(live.map((p) => [p.id, p.url] as const));
  const mediaPath = new Map<string, string>();
  const sent: (AAProgressPost & { path: string | null })[] = [];
  for (const a of assignmentRows) {
    const path = mediaOf(a.submissions);
    if (path) mediaPath.set(a.id, path);
    if (!a.creator_id) continue;
    const state = liveIds.has(a.id) ? "Posted" : SENT_STATE[a.status ?? ""];
    if (!state) continue;
    const at = a.submissions?.created_at ? Date.parse(a.submissions.created_at) : NaN;
    const sentDay = Number.isNaN(at) ? null : (keyOf.get(a.creator_id) ?? key)(at);
    /* A post made ahead, or sent after the day closed, counts toward the day it goes out. */
    const day = a.post_day && (!sentDay || a.post_day > sentDay) ? a.post_day : (sentDay ?? a.scheduled_date);
    if (!day) continue;
    const ahead = state === "Approved" && a.publish_at && Date.parse(a.publish_at) > now;
    sent.push({ id: a.id, creatorId: a.creator_id, state, day, title: a.briefs?.title ?? "Post", thumb: null, publishAt: ahead ? a.publish_at : null, url: liveUrl.get(a.id) ?? null, path });
  }

  /* Pictures: a post's own video or first slide, and each creator's photo. Signed for an hour. */
  const wanted = [...new Set([...live.map((p) => mediaPath.get(p.id)), ...sent.map((p) => p.path)].filter((x): x is string => !!x))];
  const signed = new Map<string, string>();
  for (let i = 0; i < wanted.length; i += 100) {
    const { data } = await supabase.storage.from("videos").createSignedUrls(wanted.slice(i, i + 100), 3600);
    for (const e of data ?? []) if (e.path && e.signedUrl) signed.set(e.path, e.signedUrl);
  }
  const thumbOf = (path: string | null | undefined): AAThumb | null => {
    const url = path ? signed.get(path) : null;
    return url ? { url, kind: /\.(jpe?g|png|webp)$/i.test(path as string) ? "image" : "video" } : null;
  };
  for (const p of live) p.thumb = thumbOf(mediaPath.get(p.id));
  const progressPosts: AAProgressPost[] = sent.map(({ path, ...p }) => ({ ...p, thumb: thumbOf(path) }));

  const avatarPaths = roster.map((r) => r.avatar_path).filter((x): x is string => !!x);
  const photo = new Map<string, string>();
  if (avatarPaths.length) {
    const { data } = await supabase.storage.from("avatars").createSignedUrls(avatarPaths, 3600);
    for (const e of data ?? []) if (e.path && e.signedUrl) photo.set(e.path, e.signedUrl);
  }
  const handles = new Map<string, string>();
  const approved = new Set<string>();
  for (const acc of (accountsRes.data ?? []) as { creator_id: string; tiktok_handle: string | null; instagram_handle: string | null; status: string | null }[]) {
    if (acc.status === "approved") approved.add(acc.creator_id);
    const h = acc.tiktok_handle ?? acc.instagram_handle;
    if (h && !handles.has(acc.creator_id)) handles.set(acc.creator_id, h.startsWith("@") ? h : `@${h}`);
  }
  const warming = new Map((warmupsRes.data ?? []).map((w) => [w.creator_id, w.ends_at] as const));
  const listing = (listingsRes.data ?? []).slice().sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || b.updated_at.localeCompare(a.updated_at))[0];
  const perDay = Math.max(1, listing?.posts_per_day_min ?? DEFAULT_PER_DAY);
  const postDays = listing?.post_days?.length ? listing.post_days : [0, 1, 2, 3, 4, 5, 6];
  const starts = new Map((startsRes.data ?? []).map((r) => [r.creator_id, r.start_date] as const));
  /* What each creator signed comes first; the newest open agreement wins. */
  const terms = new Map<string, { perDay: number | null; postDays: number[] | null }>();
  for (const row of signedRes.data ?? []) {
    const t = (row.pay_terms ?? {}) as { posts_per_day_min?: unknown; post_days?: unknown };
    terms.set(row.creator_id, {
      perDay: typeof t.posts_per_day_min === "number" ? t.posts_per_day_min : null,
      postDays: Array.isArray(t.post_days) && t.post_days.length ? (t.post_days as number[]) : null,
    });
  }
  const sentBy = new Set(progressPosts.map((p) => p.creatorId));
  const progressCreators: AAProgressCreator[] = roster.map((r) => {
    const mine = terms.get(r.id);
    const days = mine?.postDays ? mine.postDays.filter((d) => postDays.includes(d)) : null;
    return {
      id: r.id,
      name: r.full_name?.trim() || "Creator",
      photo: r.avatar_path ? (photo.get(r.avatar_path) ?? null) : null,
      handle: handles.get(r.id) ?? null,
      views: byCreator.get(r.id)?.views ?? 0,
      today: (keyOf.get(r.id) ?? key)(now),
      phase: warming.has(r.id) ? "warming" : !approved.has(r.id) && !sentBy.has(r.id) ? "setup" : "posting",
      warmupEndsAt: warming.get(r.id) ?? null,
      startDate: starts.get(r.id) ?? null,
      perDay: Math.max(1, Math.round(mine?.perDay ?? perDay)),
      postDays: days?.length ? days : postDays,
    };
  });

  const creators: AACreator[] = roster
    .filter((r) => r.member_role === "creator")
    .map((r) => ({
      id: r.id,
      name: r.full_name?.trim() || "Creator",
      views: byCreator.get(r.id)?.views ?? 0,
      posts: byCreator.get(r.id)?.posts ?? 0,
    }));

  const salesOn = Boolean((billingRes.data as { stripe_connected_at?: string | null } | null)?.stripe_connected_at);
  const tracking = Boolean((sourceRes.data as { last_event_at?: string | null } | null)?.last_event_at);

  return { today, days, posts: live, creators, progress: { creators: progressCreators, posts: progressPosts }, sales: salesOn, signups: salesOn || tracking };
}

export const getAppAnalytics = cache(fetchAppAnalytics);
