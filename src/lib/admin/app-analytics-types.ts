/* Shapes and calendar helpers shared by the Analytics server read and the
   client panes (no server imports here). */

export type AAFormat = "video" | "photo_carousel";

export type AAPost = {
  id: string;
  title: string;
  hook: string | null;
  creatorId: string | null;
  creatorName: string;
  format: AAFormat;
  /** Day it went live, YYYY-MM-DD. */
  day: string;
  views: number;
  tiktokViews: number;
  instagramViews: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  earnedCents: number;
  url: string | null;
  /** Views gained per day: [all platforms, Instagram part]. */
  daily: Record<string, [number, number]>;
};

export type AADay = {
  day: string;
  views: number;
  instagramViews: number;
  signups: number;
  salesCents: number;
};

export type AACreator = {
  id: string;
  name: string;
  views: number;
  posts: number;
};

export type AppAnalytics = {
  today: string;
  days: AADay[];
  posts: AAPost[];
  creators: AACreator[];
  /** Revenue: Stripe linked. Sign ups: Stripe or the company's own database. */
  sales: boolean;
  signups: boolean;
};

/** YYYY-MM-DD plus n days, on the calendar (no clock involved). */
export function shiftDay(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

