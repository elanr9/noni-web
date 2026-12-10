import { createServiceClient } from "@/lib/supabase/service";

/* Scout: creators Noni found for a company outside Noni (scout edge
   function, migration 161). Read with the service client; callers gate
   access first. */

export type ScoutPlatform = "tiktok" | "instagram";

export type ScoutStatus =
  | "found"
  | "vetting"
  | "match"
  | "skipped"
  | "contacted"
  | "replied"
  | "applied"
  | "joined"
  | "passed";

export type ScoutKind = "ugc" | "creator" | "niche";
export type ScoutGender = "female" | "male";
export type ScoutAge = "18-24" | "25-34" | "35+";

export type ScoutVideo = {
  url: string;
  cover: string | null;
  views: number | null;
  likes?: number | null;
  comments?: number | null;
  caption: string;
  posted_at: string | null;
};

export type ScoutCreator = {
  id: string;
  /** The run that found them; null for people who came through the join link. */
  run_id: string | null;
  /** search: read from the platform for this company. pool: someone Scout already knew. link: applied with the join link. */
  source: "search" | "pool" | "link";
  platform: ScoutPlatform;
  handle: string;
  name: string | null;
  avatar_url: string | null;
  bio: string | null;
  followers: number | null;
  median_views: number | null;
  /** Posts a week over the last 90 days; null when no post dates were read. */
  posts_per_week: number | null;
  last_post_at: string | null;
  /** Percent. TikTok: likes and comments over views. Instagram: over followers. */
  engagement_rate: number | null;
  /** ugc: already makes brand videos. creator: posts for an audience. niche: a person in the niche. */
  kind: ScoutKind | null;
  on_camera: boolean | null;
  gender: ScoutGender | null;
  age: ScoutAge | null;
  email: string | null;
  videos: ScoutVideo[];
  score: number | null;
  why: string | null;
  tags: string[];
  dm: string | null;
  email_subject: string | null;
  email_body: string | null;
  status: ScoutStatus;
  code: string;
  contacted_at: string | null;
  joined_at: string | null;
  created_at: string;
};

export type ScoutRunStatus = "planning" | "searching" | "enriching" | "vetting" | "done" | "failed";

export type ScoutRun = {
  id: string;
  /** The saved search this run belongs to; null when the run started it. */
  search_id: string | null;
  title: string | null;
  brief: string;
  plan: {
    title?: string;
    ideal?: string;
    tiktok_queries?: string[];
    tiktok_hashtags?: string[];
    instagram_hashtags?: string[];
    /** Account searches: who people are, by name and bio. */
    account_queries?: string[];
  };
  status: ScoutRunStatus;
  counts: { posts?: number; accounts?: number; shortlisted?: number; vetted?: number; matches?: number };
  error: string | null;
  lease_until: string | null;
  created_at: string;
  finished_at: string | null;
};

/** A saved search: its first run and every Find more after it. */
export type ScoutSearch = {
  id: string;
  title: string;
  brief: string;
  created_at: string;
  runIds: string[];
  /** Its newest run, which says whether it is still going. */
  last: ScoutRun;
};

export type ScoutData = {
  companyId: string;
  companyName: string;
  color: string | null;
  joinSlug: string;
  /** The company's newest run. */
  run: ScoutRun | null;
  /** Newest first. */
  searches: ScoutSearch[];
  /** Searches left this calendar month. */
  left: number;
  /** The company's open request for a new search, which Noni runs from ops. */
  request: { id: string; brief: string; created_at: string } | null;
  creators: ScoutCreator[];
  /** What the first message to a creator is filled in from. Absent on previews. */
  pitch?: ScoutPitch;
  /** Who should post, written from what the company already said (its
      campaign's "who you want", else its niche), so the box never starts empty. */
  suggestedBrief?: string;
};

/** The company's side of the first message: its name, its handle on each platform and what a month pays. */
export type ScoutPitch = {
  company: string;
  handle: { tiktok: string; instagram: string };
  /** "$600-1.5k", or empty when the campaign has no pay set. */
  pay: string;
};

/** Who is sending: the manager's first name, their phone and, when they gave one, their title. */
export type ScoutSender = { name: string; phone: string; title: string };

/** Each search costs about $2 to $3 of Apify, so a company gets three a month. Matches the scout edge function. */
export const SEARCHES_A_MONTH = 3;

export const ACTIVE_RUN: ScoutRunStatus[] = ["planning", "searching", "enriching", "vetting"];

const CREATOR_COLUMNS =
  "id, run_id, source, platform, handle, name, avatar_url, bio, followers, median_views, posts_per_week, last_post_at, engagement_rate, kind, on_camera, gender, age, email, videos, score, why, tags, dm, email_subject, email_body, status, code, contacted_at, joined_at, created_at";

/* Vetted and turned down by Claude or skipped by the company: only the
   strongest of each search are worth showing again. */
const SKIPPED_SHOWN = 300;

/* Everyone on the board. A search returns hundreds and the API pages at
   1000 rows, so this reads page after page. Accounts still being read
   (found, vetting) are not on the board yet. */
async function loadCreators(db: ReturnType<typeof createServiceClient>, companyId: string, searches: ScoutSearch[]): Promise<ScoutCreator[]> {
  const board: ScoutCreator[] = [];
  for (let from = 0; from < 5000; from += 1000) {
    const { data } = await db
      .from("scout_creators")
      .select(CREATOR_COLUMNS)
      .eq("company_id", companyId)
      .not("status", "in", "(found,vetting,skipped)")
      .order("score", { ascending: false, nullsFirst: false })
      .order("id")
      .range(from, from + 999);
    board.push(...((data ?? []) as ScoutCreator[]));
    if ((data?.length ?? 0) < 1000) break;
  }
  const skipped = await Promise.all(
    searches.map((s) =>
      db
        .from("scout_creators")
        .select(CREATOR_COLUMNS)
        .eq("company_id", companyId)
        .eq("status", "skipped")
        .in("run_id", s.runIds)
        .order("score", { ascending: false, nullsFirst: false })
        .order("id")
        .limit(SKIPPED_SHOWN),
    ),
  );
  return [...board, ...skipped.flatMap((r) => (r.data ?? []) as ScoutCreator[])];
}

/* A run's name: the planner's title, else the start of its brief. */
function titleOf(r: ScoutRun): string {
  const t = (r.title ?? r.plan.title ?? "").trim();
  if (t) return t;
  const words = r.brief.trim().split(/\s+/).filter(Boolean);
  return words.length ? words.slice(0, 4).join(" ").replace(/[.,;:]+$/, "") : "Search";
}

/* Runs folded into saved searches, newest first. A run whose first run is
   gone stands as its own search. */
export function groupSearches(runs: ScoutRun[]): ScoutSearch[] {
  const ids = new Set(runs.map((r) => r.id));
  const byHead = new Map<string, ScoutRun[]>();
  for (const r of [...runs].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))) {
    const head = r.search_id && ids.has(r.search_id) ? r.search_id : r.id;
    byHead.set(head, [...(byHead.get(head) ?? []), r]);
  }
  return [...byHead.entries()]
    .map(([id, list]) => {
      const first = list.find((r) => r.id === id) ?? list[0];
      return { id, title: titleOf(first), brief: first.brief, created_at: first.created_at, runIds: list.map((r) => r.id), last: list[list.length - 1] };
    })
    .sort((a, b) => Date.parse(b.last.created_at) - Date.parse(a.last.created_at));
}

/* The month starts at midnight in New York (5am UTC, near enough in summer
   time too), so it does not turn over at 7pm for a US company. Matches the
   scout edge function. */
export function monthStart(now = new Date()): number {
  const [m, y] = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "numeric", year: "numeric" }).format(now).split("/").map(Number);
  return Date.UTC(y, m - 1, 1, 5);
}

export function searchesLeft(runs: ScoutRun[], now = new Date()): number {
  const month = monthStart(now);
  const used = runs.filter((r) => r.status !== "failed" && Date.parse(r.created_at) >= month).length;
  return Math.max(0, SEARCHES_A_MONTH - used);
}

export async function loadScout(companyId: string): Promise<ScoutData | null> {
  const db = createServiceClient();
  const [{ data: company }, { data: slug }, { data: runRows }, { data: requestRow }] = await Promise.all([
    db.from("companies").select("id, name, website, settings").eq("id", companyId).maybeSingle(),
    db.rpc("scout_join_slug", { p_company_id: companyId }),
    db
      .from("scout_runs")
      .select("id, search_id, title, brief, plan, status, counts, error, lease_until, created_at, finished_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(200),
    db.from("scout_requests").select("id, brief, created_at").eq("company_id", companyId).is("handled_at", null).maybeSingle(),
  ]);
  const { data: wanted } = await db
    .from("marketplace_listings" as never)
    .select("requirements, tiktok, instagram, posts_per_day_min, posts_per_day_max, post_days, video_post_cents, cents_per_1k_views, view_pay_cap_cents")
    .eq("company_id", companyId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!company) return null;
  const runs = (runRows ?? []) as ScoutRun[];
  const searches = groupSearches(runs);
  const creators = await loadCreators(db, companyId, searches);
  const settings = (company.settings ?? {}) as { overlay_theme?: { color?: unknown }; account_template?: { niche?: unknown } };
  const requirements = ((wanted as { requirements?: string | null } | null)?.requirements ?? "").trim();
  const niche = typeof settings.account_template?.niche === "string" ? settings.account_template.niche.trim() : "";
  const suggestedBrief = requirements || (niche ? `Creators who post about ${niche.charAt(0).toLowerCase()}${niche.slice(1)}` : "");
  const color = typeof settings.overlay_theme?.color === "string" ? settings.overlay_theme.color : null;
  const listing = (wanted ?? null) as (PitchTerms & { tiktok?: string | null; instagram?: string | null }) | null;
  /* The company's own handle; one that was never given falls back to its website, which is what most use. */
  const site = cleanHandle((company as { website?: string | null }).website ?? "");
  const pitch: ScoutPitch = {
    company: company.name as string,
    handle: { tiktok: cleanHandle(listing?.tiktok ?? "") || site, instagram: cleanHandle(listing?.instagram ?? "") || site },
    pay: listing ? payRange(listing) : "",
  };
  return {
    pitch,
    companyId,
    companyName: company.name as string,
    color,
    joinSlug: (slug as string | null) ?? "",
    run: runs[0] ?? null,
    searches,
    left: searchesLeft(runs),
    request: (requestRow as ScoutData["request"]) ?? null,
    creators,
    suggestedBrief,
  };
}

export function joinUrl(origin: string, slug: string, code?: string): string {
  return `${origin}/join/${slug}${code ? `?c=${code}` : ""}`;
}

export function profileUrl(platform: ScoutPlatform, handle: string): string {
  return platform === "tiktok" ? `https://www.tiktok.com/@${handle}` : `https://www.instagram.com/${handle}/`;
}

export function compact(n: number | null | undefined): string {
  if (n === null || n === undefined) return "";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, "")}k`;
  return String(n);
}

/* ------------------------------------------------------------------ ranking

   Scout is not looking for the biggest account. Best puts first the people
   who fit the niche (Claude's score), post often and recently, get a
   response from their audience, and are small enough to be cheap and easy
   to work with. Each part is 0 to 100. */

const DAY = 86_400_000;

export function daysSince(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / DAY)) : null;
}

/* How often and how recently they post. Five posts a week and a post in
   the last seven days is full marks; nothing in 60 days is none. */
export function activityOf(c: Pick<ScoutCreator, "posts_per_week" | "last_post_at">, now = Date.now()): number {
  const days = daysSince(c.last_post_at, now);
  if (c.posts_per_week === null && days === null) return 0;
  const often = Math.min(1, (c.posts_per_week ?? 0) / 5);
  const recent = days === null ? 0 : days <= 7 ? 1 : Math.max(0, 1 - (days - 7) / 53);
  return Math.round(100 * (0.6 * often + 0.4 * recent));
}

function engagementOf(rate: number | null): number {
  return rate === null ? 40 : Math.min(100, (rate / 8) * 100);
}

/* 1k to 50k followers is the sweet spot: a real audience, still easy to sign. */
function sizeOf(followers: number | null): number {
  if (followers === null) return 50;
  if (followers < 300) return 40;
  if (followers < 1_000) return 70;
  if (followers <= 50_000) return 100;
  if (followers <= 150_000) return 70;
  if (followers <= 500_000) return 45;
  return 25;
}

export function rankOf(c: ScoutCreator, now = Date.now()): number | null {
  if (c.score === null) return null;
  return Math.round(0.5 * c.score + 0.2 * activityOf(c, now) + 0.15 * engagementOf(c.engagement_rate) + 0.15 * sizeOf(c.followers));
}

export const SCOUT_SORTS = ["Best", "Smallest", "Biggest", "Most active", "Most engaged"] as const;
export type ScoutSort = (typeof SCOUT_SORTS)[number];

/* Unknowns always sort last, whichever way the list runs. */
export function sortScout(rows: ScoutCreator[], sort: ScoutSort, now = Date.now()): ScoutCreator[] {
  const key = (c: ScoutCreator): number | null => {
    if (sort === "Smallest") return c.followers === null ? null : -c.followers;
    if (sort === "Biggest") return c.followers;
    if (sort === "Most active") return c.posts_per_week === null && !c.last_post_at ? null : activityOf(c, now) + Math.min(21, c.posts_per_week ?? 0) / 100;
    if (sort === "Most engaged") return c.engagement_rate;
    return rankOf(c, now);
  };
  return rows
    .map((c) => ({ c, k: key(c) }))
    .sort((a, b) => {
      if (a.k === null || b.k === null) return a.k === b.k ? (b.c.score ?? 0) - (a.c.score ?? 0) : a.k === null ? 1 : -1;
      return b.k - a.k || (b.c.score ?? 0) - (a.c.score ?? 0);
    })
    .map((x) => x.c);
}

/* ------------------------------------------------------------------ filters */

export const SIZE_BANDS = [
  { key: "xs", label: "Under 5k", min: 0, max: 5_000 },
  { key: "s", label: "5k to 25k", min: 5_000, max: 25_000 },
  { key: "m", label: "25k to 100k", min: 25_000, max: 100_000 },
  { key: "l", label: "Over 100k", min: 100_000, max: Infinity },
] as const;
export type SizeBand = (typeof SIZE_BANDS)[number]["key"];

export type ScoutFilters = {
  platform: ScoutPlatform[];
  size: SizeBand[];
  kind: ScoutKind[];
  gender: ScoutGender[];
  age: ScoutAge[];
  /** week: posted in the last 7 days. often: 3 or more posts a week. */
  activity: ("week" | "often")[];
  more: ("camera" | "email")[];
};

export const NO_FILTERS: ScoutFilters = { platform: [], size: [], kind: [], gender: [], age: [], activity: [], more: [] };

export function filterCount(f: ScoutFilters): number {
  return f.platform.length + f.size.length + f.kind.length + f.gender.length + f.age.length + f.activity.length + f.more.length;
}

/* Any of the picks inside a group, every group that has a pick. Someone
   whose gender or age is not known is left out once that group is used. */
export function passes(c: ScoutCreator, f: ScoutFilters, now = Date.now()): boolean {
  if (f.platform.length && !f.platform.includes(c.platform)) return false;
  if (f.size.length) {
    const n = c.followers;
    if (n === null || !SIZE_BANDS.some((b) => f.size.includes(b.key) && n >= b.min && n < b.max)) return false;
  }
  if (f.kind.length && (!c.kind || !f.kind.includes(c.kind))) return false;
  if (f.gender.length && (!c.gender || !f.gender.includes(c.gender))) return false;
  if (f.age.length && (!c.age || !f.age.includes(c.age))) return false;
  if (f.activity.includes("week")) {
    const d = daysSince(c.last_post_at, now);
    if (d === null || d > 7) return false;
  }
  if (f.activity.includes("often") && (c.posts_per_week ?? 0) < 3) return false;
  if (f.more.includes("camera") && c.on_camera !== true) return false;
  if (f.more.includes("email") && !c.email) return false;
  return true;
}

/* A search for the people the filters ask for: where to look, how big, and
   who they must be in plain words for the planner. Posting and email are
   not searchable, so they stay filters only. */
export function searchFromFilters(f: ScoutFilters): {
  platforms: ScoutPlatform[];
  minFollowers: number | null;
  maxFollowers: number | null;
  want: string;
  filters: { gender: string[]; age: string[]; kind: string[]; on_camera: boolean };
} {
  const bands = SIZE_BANDS.filter((b) => f.size.includes(b.key));
  const want: string[] = [];
  if (f.gender.length === 1) want.push(f.gender[0] === "female" ? "Only women." : "Only men.");
  if (f.age.length) {
    const names = { "18-24": "18 to 24", "25-34": "25 to 34", "35+": "35 and up" } as const;
    want.push(`Ages ${f.age.map((a) => names[a]).join(" or ")}.`);
  }
  if (f.kind.length) {
    const names = {
      ugc: "people who already make UGC or brand videos",
      creator: "small creators who post often",
      niche: "everyday people who are the niche",
    } as const;
    want.push(`Only ${f.kind.map((k) => names[k]).join(", or ")}.`);
  }
  if (bands.length && Math.max(...bands.map((b) => b.max)) <= 5_000) want.push("Small accounts, under 5k followers.");
  if (f.more.includes("camera")) want.push("They show their face on camera.");
  return {
    platforms: f.platform.length ? [...f.platform] : ["tiktok", "instagram"],
    minFollowers: bands.length ? Math.min(...bands.map((b) => b.min)) : null,
    maxFollowers: bands.length ? Math.min(5_000_000, Math.max(...bands.map((b) => b.max))) : null,
    want: want.join(" "),
    filters: { gender: [...f.gender], age: [...f.age], kind: [...f.kind], on_camera: f.more.includes("camera") },
  };
}

/* What typing in the search box matches: their handle, name, bio, tags, why
   they fit and the captions of their videos. Every word has to be there. */
export function searchText(c: ScoutCreator): string {
  return [c.handle, c.name, c.bio, c.tags.join(" "), c.why, c.kind, ...c.videos.map((v) => v.caption)]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function matchesText(haystack: string, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((w) => haystack.includes(w));
}

/* ------------------------------------------------------------------ first message

   One template for every company, filled in from what Noni already knows:
   no model writes it. The same words are in the app (noni lib/scout.ts);
   change both together. */

type PitchTerms = {
  posts_per_day_min?: number | null;
  posts_per_day_max?: number | null;
  post_days?: number[] | null;
  video_post_cents?: number | null;
  cents_per_1k_views?: number | null;
  view_pay_cap_cents?: number | null;
};

function cleanHandle(raw: string): string {
  let h = raw.trim().toLowerCase();
  for (const lead of ["https://", "http://", "www.", "instagram.com/", "tiktok.com/", "@"]) {
    if (h.startsWith(lead)) h = h.slice(lead.length);
  }
  return h.split("/")[0].split("?")[0];
}

function dollars(cents: number): string {
  const n = cents / 100;
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return String(Math.round(n));
}

/* A month's pay, the same sum the campaign page shows creators (monthlyRange
   in the app): the fewest posts a day at the low end; the most posts a day
   plus two posts at the view pay cap at the high end. */
export function payRange(t: PitchTerms): string {
  const min = Math.max(1, t.posts_per_day_min ?? 1);
  const max = Math.max(min, t.posts_per_day_max ?? min);
  const week = new Set((t.post_days ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)).size || 7;
  const days = Math.round((30 * week) / 7);
  const post = t.video_post_cents ?? 0;
  const viewPay = (t.cents_per_1k_views ?? 0) > 0 && (t.view_pay_cap_cents ?? 0) > 0;
  const low = min * days * post;
  const high = max * days * post + (viewPay ? 2 * (t.view_pay_cap_cents ?? 0) : 0);
  if (high <= 0) return "";
  if (low <= 0) return `up to $${dollars(high)}`;
  return high > low ? `$${dollars(low)}-${dollars(high)}` : `$${dollars(low)}`;
}

/** The name to greet them by: the first word of their name when it reads as a name, else nothing. */
export function firstName(name: string | null, handle: string): string {
  const first = (name ?? "").trim().split(/[^\p{L}]+/u).filter(Boolean)[0] ?? "";
  if (first.length < 2 || first.length > 14) return "";
  if (first.toLowerCase() === handle.toLowerCase()) return "";
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

/** "954-770-9208" from whatever was typed or stored. */
export function phoneLabel(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : raw.trim();
}

/** Who the search was for, as it reads mid sentence: "creators who post about college soccer". */
export function whoFrom(brief: string): string {
  let t = brief.trim();
  while (t.endsWith(".") || t.endsWith("!")) t = t.slice(0, -1).trim();
  return t ? t.charAt(0).toLowerCase() + t.slice(1) : "creators";
}

export function scoutMessage(p: {
  creator: Pick<ScoutCreator, "name" | "handle" | "platform">;
  sender: ScoutSender;
  pitch: ScoutPitch;
  who: string;
}): string {
  const first = firstName(p.creator.name, p.creator.handle);
  const handle = p.pitch.handle[p.creator.platform];
  const from = p.sender.title ? ` the ${p.sender.title} at` : handle ? " from" : " with";
  const at = handle ? `@${handle}` : p.pitch.company;
  const pay = p.pitch.pay ? `${p.pitch.pay}/month and ` : "it ";
  return (
    "PAID OPPORTUNITY\n\n" +
    `Hey${first ? ` ${first}` : ""}, I'm ${p.sender.name}${from} ${at}! ` +
    `We're launching a UGC program for ${p.pitch.company} this week and are looking for ${p.who} just like you, ` +
    `${pay}will take 5 min/day, if you're interested shoot me a text at ${phoneLabel(p.sender.phone)} and I can tell you a bit more!`
  );
}

/** Where a message to them is typed: Instagram opens the chat itself; TikTok has no such link, so their profile. */
export function dmUrl(platform: ScoutPlatform, handle: string): string {
  return platform === "instagram" ? `https://ig.me/m/${handle}` : profileUrl(platform, handle);
}

export function perWeek(n: number | null): string {
  if (n === null) return "";
  if (n > 0 && n < 1) return "<1";
  return n >= 10 ? String(Math.round(n)) : String(n).replace(/\.0$/, "");
}

export function lastPosted(iso: string | null, now = Date.now()): string {
  const d = daysSince(iso, now);
  if (d === null) return "";
  if (d === 0) return "Today";
  if (d < 14) return `${d}d`;
  if (d < 60) return `${Math.floor(d / 7)}w`;
  return `${Math.floor(d / 30)}mo`;
}
