/* Spans, buckets and metrics for Analytics, ported from the app
   (components/admin/v2/analytics/series.ts and periods.ts) so the website
   adds up the same way. Days are YYYY-MM-DD keys on the company calendar. */

import { shiftDay, type AADay, type AAPost } from "@/lib/admin/app-analytics-types";

export { shiftDay };

export const C = {
  bg: "#F2F3F5",
  card: "#FFFFFF",
  ink: "#111114",
  grey4: "#6B6B76",
  grey3: "#AEAEB7",
  grey2: "#E4E4E9",
  grey1: "#F2F3F5",
  blue: "#1BA6EE",
  blueDeep: "#0A7FC2",
  blueTint: "#E3F4FD",
  green: "#1F9D5B",
  greenTint: "#E2F5EA",
  purple: "#7C5CE6",
  purpleTint: "#EEE9FB",
  pink: "#E0457B",
  pinkTint: "#FCE7EF",
} as const;

export const SHADOW_CARD = "0 1px 2px rgba(16,24,40,0.04), 0 6px 16px rgba(16,24,40,0.06)";
export const SHADOW_RAISED = "0 4px 12px rgba(16,24,40,0.14)";
export const EASE = "cubic-bezier(0.22, 0.61, 0.36, 1)";

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function fmt(n: number): string {
  const v = Math.max(0, Math.round(n));
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(v);
}

export function sales(cents: number): string {
  return `$${fmt(cents / 100)}`;
}

function parts(key: string): [number, number, number] {
  const [y, m, d] = key.split("-").map(Number);
  return [y, m, d];
}

export function shortDate(key: string): string {
  const [, m, d] = parts(key);
  return `${MONTHS_SHORT[m - 1]} ${d}`;
}

export function fmtRange(a: string, b: string): string {
  const [, am, ad] = parts(a);
  const [, bm, bd] = parts(b);
  return am === bm ? `${MONTHS_SHORT[am - 1]} ${ad} to ${bd}` : `${MONTHS_SHORT[am - 1]} ${ad} to ${MONTHS_SHORT[bm - 1]} ${bd}`;
}

export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = parts(a);
  const [by, bm, bd] = parts(b);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 864e5);
}

export function weekday(key: string): number {
  const [y, m, d] = parts(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function monthOf(key: string): { month: number; year: number } {
  const [y, m] = parts(key);
  return { month: m - 1, year: y };
}

export type Span = "7d" | "30d" | "90d" | "all";

export const SPANS: readonly { key: Span; label: string }[] = [
  { key: "7d", label: "7D" },
  { key: "30d", label: "30D" },
  { key: "90d", label: "90D" },
  { key: "all", label: "All" },
];

const SPAN_DAYS: Record<Exclude<Span, "all">, number> = { "7d": 7, "30d": 30, "90d": 90 };
const DAILY_MAX = 120;

export type Bucket = {
  /** Inclusive first day, exclusive end day. */
  from: string;
  to: string;
  label: string;
  views: number;
  igViews: number;
  signups: number;
  revenueCents: number;
  posts: number;
  spentCents: number;
};

export type Window = { from: string; to: string; prevFrom: string | null };

export function firstDate(days: AADay[], posts: AAPost[], today: string): string {
  let first: string | null = null;
  for (const d of days) if (d.views > 0 && (first === null || d.day < first)) first = d.day;
  for (const p of posts) if (first === null || p.day < first) first = p.day;
  return first ?? today;
}

export function windowFor(span: Span, since: string, today: string): Window {
  const to = shiftDay(today, 1);
  if (span === "all") {
    const week = shiftDay(today, -6);
    return { from: since < week ? since : week, to, prevFrom: null };
  }
  const n = SPAN_DAYS[span];
  const from = shiftDay(to, -n);
  return { from, to, prevFrom: shiftDay(from, -n) };
}

export function bucketsFor(from: string, to: string, days: AADay[], posts: AAPost[]): Bucket[] {
  type Acc = Omit<Bucket, "from" | "to" | "label">;
  const byDay = new Map<string, Acc>();
  const at = (k: string) => {
    let d = byDay.get(k);
    if (!d) {
      d = { views: 0, igViews: 0, signups: 0, revenueCents: 0, posts: 0, spentCents: 0 };
      byDay.set(k, d);
    }
    return d;
  };
  for (const d of days) {
    const b = at(d.day);
    b.views += d.views;
    b.igViews += Math.min(d.views, d.instagramViews);
    b.signups += d.signups;
    b.revenueCents += d.salesCents;
  }
  for (const p of posts) {
    const b = at(p.day);
    b.posts += 1;
    b.spentCents += p.earnedCents;
  }
  const total = Math.max(1, daysBetween(from, to));
  const step = total > DAILY_MAX ? 7 : 1;
  const out: Bucket[] = [];
  for (let end = to; end > from; end = shiftDay(end, -step)) {
    const back = shiftDay(end, -step);
    const start = back < from ? from : back;
    const b: Bucket = {
      from: start,
      to: end,
      label: step === 1 ? shortDate(start) : fmtRange(start, shiftDay(end, -1)),
      views: 0,
      igViews: 0,
      signups: 0,
      revenueCents: 0,
      posts: 0,
      spentCents: 0,
    };
    for (let d = start; d < end; d = shiftDay(d, 1)) {
      const v = byDay.get(d);
      if (!v) continue;
      b.views += v.views;
      b.igViews += v.igViews;
      b.signups += v.signups;
      b.revenueCents += v.revenueCents;
      b.posts += v.posts;
      b.spentCents += v.spentCents;
    }
    out.push(b);
  }
  return out.reverse();
}

export type MetricKey = "views" | "revenue" | "signups" | "spent";

export type Metric = {
  key: MetricKey;
  label: string;
  color: string;
  tint: string;
  of: (b: Bucket) => number;
  format: (n: number) => string;
};

const METRICS: Record<MetricKey, Metric> = {
  views: { key: "views", label: "Views", color: C.blue, tint: C.blueTint, of: (b) => b.views, format: fmt },
  revenue: { key: "revenue", label: "Revenue", color: C.green, tint: C.greenTint, of: (b) => b.revenueCents, format: sales },
  signups: { key: "signups", label: "Sign ups", color: C.purple, tint: C.purpleTint, of: (b) => b.signups, format: fmt },
  spent: { key: "spent", label: "Spent", color: C.pink, tint: C.pinkTint, of: (b) => b.spentCents, format: sales },
};

const PLATFORM_VIEWS: Record<"tt" | "ig", Metric> = {
  tt: { ...METRICS.views, color: C.ink, tint: C.grey2, of: (b) => b.views - b.igViews },
  ig: { ...METRICS.views, color: C.pink, tint: C.pinkTint, of: (b) => b.igViews },
};

export type Platform = "all" | "tt" | "ig";

export function metricsFor(view: { sales: boolean; signups: boolean; spend: boolean }, platform: Platform): Metric[] {
  const keys: MetricKey[] = ["views"];
  if (view.sales) keys.push("revenue");
  if (view.signups) keys.push("signups");
  if (view.spend) keys.push("spent");
  return keys.slice(0, 3).map((k) => (k === "views" && platform !== "all" ? PLATFORM_VIEWS[platform] : METRICS[k]));
}

export function sumOf(buckets: Bucket[], m: Metric): number {
  return buckets.reduce((n, b) => n + m.of(b), 0);
}

export function changeOf(now: number, before: number | null): number | null {
  if (before == null || before <= 0 || now === before) return null;
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? null : pct;
}

export function niceTicks(max: number): number[] {
  if (max <= 0) return [0];
  const raw = max / 3;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow);
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) ticks.push(v);
  return ticks;
}

/** Views a post gained inside [from, to), on one platform or both, whenever it was posted. */
export function gainedBetween(p: AAPost, from: string, to: string, platform: Platform): number {
  let n = 0;
  for (const k in p.daily) {
    if (k < from || k >= to) continue;
    const [all, ig] = p.daily[k];
    n += platform === "tt" ? all - ig : platform === "ig" ? ig : all;
  }
  return n;
}

/** Poster gradient when a post has no frame, seeded by its title as in the app. */
const GRADIENTS: readonly (readonly [string, string])[] = [
  ["#4FB8F5", "#7C5CE6"],
  ["#F6A23B", "#E0457B"],
  ["#2BBF7A", "#1BA6EE"],
  ["#8E6CF0", "#1BA6EE"],
  ["#F06292", "#F6A23B"],
  ["#26C6DA", "#1BA6EE"],
  ["#EF5350", "#7C5CE6"],
  ["#43A047", "#C0CA33"],
  ["#546E7A", "#1BA6EE"],
  ["#90A4AE", "#4FB8F5"],
];

export function gradientFor(title: string): string {
  let h = 0;
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [a, b] = GRADIENTS[h % GRADIENTS.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}
