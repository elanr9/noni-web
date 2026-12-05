"use client";

/* Company Analytics, the app's Analytics tab on the website: Analytics,
   Creators and Posts as underline tabs, then the tab's pane. One screen, no
   scroll, on a laptop and on a phone. */

import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { sampleAppAnalytics } from "@/lib/admin/app-analytics-sample";
import type { AppAnalytics as Data } from "@/lib/admin/app-analytics-types";

import { AnalyticsPane } from "./AnalyticsPane";
import { CreatorsPane } from "./CreatorsPane";
import { PostsPane } from "./PostsPane";
import { C, EASE } from "./series";

type Tab = "analytics" | "creators" | "posts";
const TABS: readonly { key: Tab; label: string }[] = [
  { key: "analytics", label: "Analytics" },
  { key: "creators", label: "Creators" },
  { key: "posts", label: "Posts" },
];

export function AppAnalytics({ data }: { data: Data }) {
  const [tab, setTab] = useState<Tab>("analytics");
  const row = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null);
  const i = TABS.findIndex((t) => t.key === tab);

  useLayoutEffect(() => {
    const place = () => {
      const el = labels.current[i];
      const box = row.current;
      if (!el || !box) return;
      const a = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      setBar({ left: a.left - b.left, width: a.width });
    };
    place();
    const ro = new ResizeObserver(place);
    if (row.current) ro.observe(row.current);
    return () => ro.disconnect();
  }, [i]);

  const view = { sales: data.sales, signups: data.signups, spend: true };
  // Until the first live post the Analytics tab runs on sample numbers, with every number on, under a label that says so.
  const fresh = data.posts.length === 0;
  const sample = useMemo(() => (fresh ? sampleAppAnalytics(data.today) : null), [fresh, data.today]);
  return (
    <div className="flex h-[calc(100cqh-60px)] min-h-[600px] flex-col md:h-[calc(100cqh-102px)] md:max-[1149px]:min-h-[560px] min-[1150px]:min-h-[500px]">
      <div ref={row} className="relative mb-3.5 flex shrink-0 md:gap-8" role="tablist">
        {TABS.map((t, j) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className="flex flex-1 cursor-pointer justify-center pb-2.5 pt-1 text-[17px] font-bold transition-colors duration-200 md:flex-none md:text-[20px]"
            style={{ color: tab === t.key ? C.ink : C.grey3, letterSpacing: -0.3 }}
          >
            <span
              ref={(el) => {
                labels.current[j] = el;
              }}
            >
              {t.label}
            </span>
          </button>
        ))}
        <span className="absolute bottom-0 left-0 right-0 h-px" style={{ background: C.grey2 }} />
        {bar ? (
          <span
            className="absolute bottom-0 h-[3px] rounded-full transition-[left,width] duration-300"
            style={{ left: bar.left, width: bar.width, background: C.ink, transitionTimingFunction: EASE }}
          />
        ) : null}
      </div>
      <div className="min-h-0 flex-1">
        {tab === "analytics" && sample ? (
          <div className="flex h-full flex-col">
            <span
              className="mb-2.5 flex h-7 shrink-0 items-center self-center rounded-full px-3 text-[13px] font-bold"
              style={{ background: "#FDF1DC", color: "#D97E0B" }}
            >
              Mock data until your first post
            </span>
            <div className="min-h-0 flex-1">
              <AnalyticsPane today={sample.today} days={sample.days} posts={sample.posts} view={{ sales: true, signups: true, spend: true }} />
            </div>
          </div>
        ) : tab === "analytics" ? (
          <AnalyticsPane today={data.today} days={data.days} posts={data.posts} view={view} />
        ) : tab === "creators" ? (
          <CreatorsPane creators={data.creators} />
        ) : (
          <PostsPane today={data.today} posts={data.posts} creators={data.creators} />
        )}
      </div>
    </div>
  );
}
