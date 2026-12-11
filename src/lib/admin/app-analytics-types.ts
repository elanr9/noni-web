/* Shapes and calendar helpers shared by the Analytics server read and the
   client panes (no server imports here). */

export type AAFormat = "video" | "photo_carousel";

/** A post's own picture: a frame of its video, or its first slide. */
export type AAThumb = { url: string; kind: "video" | "image" };

export type AAPost = {
  id: string;
  thumb: AAThumb | null;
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

/** A post a creator sent (in review, approved or live), on the day it counts toward. */
export type AAProgressPost = {
  id: string;
  creatorId: string;
  state: "Posted" | "Approved" | "Waiting";
  day: string;
  title: string;
  thumb: AAThumb | null;
  /** When an approved post goes out, if that is still ahead. */
  publishAt: string | null;
  url: string | null;
};

/** One creator as the app's Creators tab reads them (noni lib/post-progress.ts). */
export type AAProgressCreator = {
  id: string;
  name: string;
  photo: string | null;
  handle: string | null;
  views: number;
  /** Today on the creator's own calendar. */
  today: string;
  phase: "posting" | "warming" | "setup";
  warmupEndsAt: string | null;
  startDate: string | null;
  perDay: number;
  /** Weekdays posts are due on, 0 Sunday to 6 Saturday. */
  postDays: number[];
};

export type AppAnalytics = {
  progress: { creators: AAProgressCreator[]; posts: AAProgressPost[] };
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

