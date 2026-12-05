/* Sample Analytics for a company with no live post yet: the same shape the
   server read returns, built from fixed seeds so it looks the same on every
   load. Shown under a Mock data label and never written anywhere. A port of
   the app's sampleAnalytics (noni lib/v2-preview-data.ts). */

import { shiftDay, type AADay, type AAPost, type AppAnalytics } from "./app-analytics-types";

const CREATORS = [
  { id: "s-ava", name: "Ava" },
  { id: "s-noah", name: "Noah" },
  { id: "s-maya", name: "Maya" },
  { id: "s-leo", name: "Leo" },
];

const HOOKS = [
  "3 things I wish I knew sooner",
  "I tried it for a week",
  "Nobody talks about this",
  "POV: it finally works",
  "Stop doing this. Do this instead",
  "The one thing that changed it for me",
  "How I do it in 2 minutes",
  "Things nobody tells you",
  "My honest take after a month",
  "Watch this before you start",
  "4 myths I believed",
  "What I use every single day",
];

/** A steady number in [0, 1) for a seed. */
function rnd(n: number): number {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

function weekday(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function sampleAppAnalytics(today: string): AppAnalytics {
  // Five weeks of posts, three a day across the creators; most land in the low thousands, a few take off.
  const posts: AAPost[] = [];
  for (let d = 34; d >= 1; d--) {
    for (let k = 0; k < 3; k++) {
      const i = (d + 3) * 3 + k;
      if (i % 11 === 0) continue;
      const c = CREATORS[i % CREATORS.length];
      const views = Math.round(1800 + Math.pow(rnd(i + 3), 4) * 118000);
      const ig = Math.round(views * (0.2 + rnd(i + 17) * 0.45));
      const hook = HOOKS[(i * 5) % HOOKS.length];
      posts.push({
        id: `s${d}-${k}`,
        title: hook,
        hook,
        creatorId: c.id,
        creatorName: c.name,
        format: k === 2 ? "photo_carousel" : "video",
        day: shiftDay(today, -d),
        views,
        tiktokViews: views - ig,
        instagramViews: ig,
        likes: Math.round(views * 0.071),
        comments: Math.round(views * 0.006),
        shares: Math.round(views * 0.009),
        saves: Math.round(views * 0.012),
        earnedCents: 4000,
        url: null,
        daily: {},
      });
    }
  }

  // Twelve weeks of days: growing week over week, busier midweek, with the odd spike. Sign ups and sales trail views by a day.
  const days: AADay[] = [];
  for (let i = 83; i >= 0; i--) {
    const day = shiftDay(today, -i);
    const grown = 16000 + (83 - i) * 950;
    const wd = [0.8, 1, 0.95, 1.25, 1.1, 0.9, 0.7][weekday(day)];
    const spike = rnd(i + 7) > 0.92 ? 2.4 : 1;
    const views = Math.round(grown * wd * (0.72 + rnd(i) * 0.56) * spike);
    const pull = days.length > 0 ? (days[days.length - 1].views + views) / 2 : views;
    const signups = Math.round((pull / 2400) * (0.7 + rnd(i + 31) * 0.6));
    days.push({
      day,
      views,
      instagramViews: Math.round(views * (0.28 + rnd(i + 71) * 0.24)),
      signups,
      salesCents: Math.round(signups * 2900 * (0.6 + rnd(i + 53) * 0.8)),
    });
  }

  // Each day's views split over the posts live by then: mostly the new ones, now and then an old one that takes off.
  days.forEach((d, i) => {
    const on = posts.filter((p) => p.day <= d.day);
    if (on.length === 0) return;
    const weights = on.map((p, k) => {
      const age = Math.round((Date.parse(d.day) - Date.parse(p.day)) / 864e5);
      return ((rnd(i * 31 + k) > 0.97 ? 30 : 1) * (0.3 + rnd(i * 7 + k * 13))) / (1 + age * 0.6);
    });
    const total = weights.reduce((n, w) => n + w, 0);
    on.forEach((p, k) => {
      const share = weights[k] / total;
      const views = Math.round(d.views * share);
      if (views > 0) p.daily[d.day] = [views, Math.round(d.instagramViews * share)];
    });
  });

  const creators = CREATORS.map((c) => {
    const mine = posts.filter((p) => p.creatorId === c.id);
    return { ...c, posts: mine.length, views: mine.reduce((n, p) => n + p.views, 0) };
  });

  return { today, days, posts, creators, sales: true, signups: true };
}
