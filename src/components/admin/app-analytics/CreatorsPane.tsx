"use client";

/* Creators pane, as in the app (CreatorsPane.tsx): one ranked card per
   creator, sorted by the picked number, which sits at the right. Most viewed
   first. The cards page instead of scrolling. */

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import type { AACreator } from "@/lib/admin/app-analytics-types";

import { Avatar, Pager, Seg, useKeyedPage, useSize } from "./parts";
import { C, SHADOW_CARD, fmt } from "./series";

type Sort = "views" | "posts";

const SORTS: readonly { key: Sort; label: string }[] = [
  { key: "views", label: "Views" },
  { key: "posts", label: "Posts" },
];

const ROW_H = 76;
const GAP = 10;

export function CreatorsPane({ creators }: { creators: AACreator[] }) {
  const [sort, setSort] = useState<Sort>("views");
  const [page, setPage] = useKeyedPage(sort);
  const [boxRef, box] = useSize<HTMLDivElement>();
  const ranked = useMemo(
    () => creators.slice().sort((a, b) => (sort === "views" ? b.views - a.views : b.posts - a.posts) || b.views - a.views),
    [creators, sort],
  );

  const cols = box.w >= 760 ? 2 : 1;
  const rows = Math.max(1, Math.floor((box.h + GAP) / (ROW_H + GAP)));
  const per = rows * cols;
  const pages = Math.max(1, Math.ceil(ranked.length / per));
  const p = Math.min(page, pages - 1);
  const slice = ranked.slice(p * per, p * per + per);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {ranked.length > 1 ? (
        <div className="mb-3 flex shrink-0 items-center gap-3">
          <div className="w-full max-w-[260px]">
            <Seg options={SORTS} value={sort} onChange={setSort} />
          </div>
          <div className="ml-auto">
            <Pager page={p} pages={pages} onPage={setPage} label={`${p * per + 1} to ${Math.min(ranked.length, p * per + per)} of ${ranked.length}`} />
          </div>
        </div>
      ) : null}
      <div ref={boxRef} className="min-h-0 flex-1">
        {ranked.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[17px] font-semibold" style={{ color: C.ink }}>
            No creators yet
          </div>
        ) : box.h > 0 ? (
          <div key={`${sort}:${p}`} className="grid animate-om-fade" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: GAP }}>
            {slice.map((c, i) => {
              const rank = p * per + i + 1;
              return (
                <Link
                  key={c.id}
                  href={`/admin/team/${c.id}`}
                  className="group flex items-center gap-3 rounded-2xl bg-white py-3.5 pl-3 pr-2.5 transition-transform duration-200 active:scale-[0.99]"
                  style={{ height: ROW_H, boxShadow: SHADOW_CARD }}
                >
                  <span className="w-5 text-center text-[13px] font-bold tabular-nums" style={{ color: rank === 1 ? C.blue : C.grey3 }}>
                    {rank}
                  </span>
                  <Avatar name={c.name} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px] font-bold leading-5" style={{ color: C.ink }}>
                      {c.name}
                    </span>
                    <span className="block truncate text-[13px] leading-[18px]" style={{ color: C.grey4 }}>
                      {sort === "posts" ? `${fmt(c.views)} views` : `${c.posts} ${c.posts === 1 ? "post" : "posts"}`}
                    </span>
                  </span>
                  <span className="flex flex-col items-end">
                    <span className="text-[16px] font-bold leading-5 tabular-nums" style={{ letterSpacing: -0.2, color: C.ink }}>
                      {fmt(sort === "views" ? c.views : c.posts)}
                    </span>
                    <span className="text-[12px] font-medium leading-[14px]" style={{ color: C.grey4 }}>
                      {sort === "views" ? "views" : c.posts === 1 ? "post" : "posts"}
                    </span>
                  </span>
                  <ChevronRight size={20} color={C.grey3} className="transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
