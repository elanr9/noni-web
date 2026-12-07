"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { BarRow, Card, MonthCal } from "@/components/kit";
import { DayModal } from "@/components/ops/analytics/DayModal";
import { useOpsShell } from "@/components/ops/OpsShell";
import { barMax, creatorsInScope, filterPosts, postsOnDay } from "@/lib/ops/analytics";
import { fmtK } from "@/lib/ops/mock-data";
import type { Company, CompanyDays, Person, Post } from "@/lib/ops/types";

/* One company's numbers on one screen: four figures, then one view at a
   time (weekly views, top creators, top posts, this month by day). */

const VIEWS = ["Views", "Creators", "Posts", "Days"] as const;
type View = (typeof VIEWS)[number];

const WEEK = 7 * 24 * 60 * 60 * 1000;
const ROWS = 4;

/** A round number at or above the largest value, so the axis reads cleanly. */
function niceMax(max: number): number {
  if (max <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 5, 10].find((m) => m * pow >= max) ?? 10;
  return step * pow;
}

/** Weekly views, drawn at the size it is shown so the type never scales.
    `series` is thousands of views per week, oldest first, ending today. */
function ViewsChart({ series }: { series: number[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; now: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight, now: Date.now() });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  let chart = null;
  if (size && size.w > 0) {
    const { w, h, now } = size;
    const pad = { t: 10, r: 14, b: 26, l: 40 };
    const max = niceMax(Math.max(...series));
    const iw = w - pad.l - pad.r;
    const ih = h - pad.t - pad.b;
    const last = series.length - 1;
    const x = (i: number) => pad.l + (iw * i) / Math.max(last, 1);
    const y = (v: number) => pad.t + ih * (1 - v / max);
    const line = series.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
    /* A date under every point on a laptop, every third on a phone. */
    const every = w < 520 ? 3 : w < 760 ? 2 : 1;
    chart = (
      <svg width={w} height={h} className="block" role="img" aria-label="Views per week">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={w - pad.r} y1={pad.t + ih * f} y2={pad.t + ih * f} className="stroke-line" />
            <text
              x={pad.l - 8}
              y={pad.t + ih * f + 4}
              textAnchor="end"
              className="fill-slate-400 text-[11px] font-semibold"
            >
              {fmtK(max * (1 - f) * 1000)}
            </text>
          </g>
        ))}
        <path
          d={`${line} L${x(last).toFixed(1)} ${pad.t + ih} L${pad.l} ${pad.t + ih} Z`}
          className="fill-blue-500"
          fillOpacity={0.1}
        />
        <path
          d={line}
          fill="none"
          className="stroke-blue-500"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle cx={x(last)} cy={y(series[last])} r="4.5" className="fill-blue-500" stroke="#fff" strokeWidth="2" />
        {series.map((_, i) =>
          (last - i) % every === 0 ? (
            <text
              key={i}
              x={x(i)}
              y={h - 6}
              textAnchor={i === last ? "end" : "middle"}
              className="fill-slate-400 text-[11px] font-semibold"
            >
              {new Date(now - (last - i) * WEEK).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </text>
          ) : null,
        )}
      </svg>
    );
  }

  return (
    <div ref={ref} className="h-full w-full">
      {chart}
    </div>
  );
}

function Empty({ children }: { children: string }) {
  return (
    <div className="flex h-full items-center justify-center text-[14px] font-semibold text-slate-400">
      {children}
    </div>
  );
}

export function CompanyAnalytics({
  company,
  people,
  posts,
  days,
}: {
  company: Company;
  people: Person[];
  posts: Post[];
  days: CompanyDays;
}) {
  const router = useRouter();
  const { openUserProfile } = useOpsShell();
  const [view, setView] = useState<View>("Views");
  const [day, setDay] = useState<number | null>(null);

  const creators = creatorsInScope(people, company.id).slice(0, ROWS);
  const maxCreator = barMax(creators.map((p) => Math.round((p.viewsN ?? 0) / 1000)));
  const topPosts = filterPosts(posts, { scope: company.id }).slice(0, ROWS);
  const companyDays = days[company.id] ?? {};
  const now = new Date();
  const monthName = now.toLocaleDateString("en-US", { month: "long" });
  const hasViews = company.series.some((v) => v > 0);

  return (
    /* A laptop gives the tab what is left under the company's title and
       tab row (about 246px with the page padding); the view fills it. */
    <div className="flex flex-col gap-3.5 lg:h-[calc(100cqh-250px)] lg:min-h-[250px]">
      <Card pad={0} className="shrink-0" style={{ padding: "14px 20px" }}>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          {(
            [
              [`Views in ${monthName}`, company.series.length ? company.views : "0", company.deltas.views],
              [`Posts in ${monthName}`, String(company.posts), company.deltas.posts],
              ["Campaigns", String(company.campaigns), company.deltas.campaigns],
              ["Creators", String(company.creators), company.deltas.creators],
            ] as const
          ).map(([label, value, delta]) => (
            <span key={label} className="min-w-0">
              <span className="block truncate text-[12px] font-semibold text-slate-400">{label}</span>
              <span className="mt-0.5 flex items-baseline gap-2">
                <span className="text-[18px] font-bold tracking-[-0.3px] text-ink">{value}</span>
                {delta ? (
                  <span
                    className={`truncate text-[12px] font-semibold ${
                      delta.startsWith("+") ? "text-green" : "text-slate-400"
                    }`}
                  >
                    {delta}
                  </span>
                ) : null}
              </span>
            </span>
          ))}
        </div>
      </Card>

      <Card pad={0} className="flex min-h-0 flex-col lg:flex-1" style={{ padding: "16px 20px" }}>
        <div className="mb-3 inline-flex max-w-full shrink-0 gap-1 self-start bg-fill-quiet p-1 rounded-pill">
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`cursor-pointer border-none px-3 py-1.5 text-[13px] font-bold rounded-pill sm:px-3.5 ${
                view === v ? "bg-white text-ink shadow-card" : "bg-transparent text-slate-500"
              }`}
            >
              {v === "Days" ? monthName : v}
            </button>
          ))}
        </div>

        <div key={view} className="h-[262px] animate-om-rise overflow-hidden sm:h-[300px] lg:h-auto lg:min-h-0 lg:flex-1">
          {view === "Views" ? hasViews ? <ViewsChart series={company.series} /> : <Empty>No views yet</Empty> : null}

          {view === "Creators" ? (
            creators.length === 0 ? (
              <Empty>No creators with views yet</Empty>
            ) : (
              <div className="flex flex-col">
                {creators.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => openUserProfile(person)}
                    className="-mx-1.5 cursor-pointer border-none bg-transparent px-1.5 py-1.5 text-left transition-colors duration-[160ms] rounded-[10px] hover:bg-fill-quiet"
                  >
                    <BarRow
                      label={person.name.split(" ")[0]}
                      value={Math.round((person.viewsN ?? 0) / 1000)}
                      max={maxCreator}
                      suffix="k"
                    />
                  </button>
                ))}
              </div>
            )
          ) : null}

          {view === "Posts" ? (
            topPosts.length === 0 ? (
              <Empty>No posts yet</Empty>
            ) : (
              <div className="flex flex-col">
                {topPosts.map((post, i) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => router.push(`/ops/posts/${post.id}`)}
                    className={`flex cursor-pointer items-center gap-3 border-x-0 border-b-0 border-line bg-transparent px-0 py-1.5 text-left ${
                      i === 0 ? "border-t-0" : "border-t border-solid"
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink">{post.title}</span>
                    <span className="hidden shrink-0 text-[12.5px] font-semibold text-slate-400 sm:block">
                      {post.creator} · {post.date}
                    </span>
                    <span className="shrink-0 text-[14px] font-bold text-ink">{fmtK(post.viewsN)}</span>
                  </button>
                ))}
              </div>
            )
          ) : null}

          {view === "Days" ? (
            <MonthCal
              compact
              days={companyDays}
              onPick={setDay}
              firstWeekday={new Date(now.getFullYear(), now.getMonth(), 1).getDay()}
              daysInMonth={new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()}
              today={now.getDate()}
            />
          ) : null}
        </div>
      </Card>

      {day !== null && companyDays[day] ? (
        <DayModal
          title={`${monthName} ${day}`}
          data={companyDays[day]}
          posts={postsOnDay(posts, company.id, day)}
          onClose={() => setDay(null)}
        />
      ) : null}
    </div>
  );
}
