"use client";

import { ArrowRight, Eye, Users } from "lucide-react";

import { Pill } from "@/components/kit";

/* What a company sees the first time it opens Scout, before any search:
   what Scout is, in the owner's words (2026-12-07), beside a small example
   of the board it fills. The example is drawn, never real people, and says
   so. One button goes on to the search. */

const SAMPLE = [
  { name: "Maya", handle: "maya.recruits", on: "TikTok", followers: "24.1k", views: "18k", match: 96, tint: "#DBEAFE", ink: "#1D4ED8" },
  { name: "Jordan", handle: "d1withjordan", on: "Instagram", followers: "8.3k", views: "11k", match: 91, tint: "#DCFCE7", ink: "#15803D" },
  { name: "Sofia", handle: "sofia.soccer", on: "TikTok", followers: "51k", views: "32k", match: 88, tint: "#FEF3C7", ink: "#B45309" },
] as const;

export function ScoutIntro({ accent, onStart }: { accent: string; onStart: () => void }) {
  return (
    <div className="mx-auto mt-4 flex w-full max-w-[1040px] flex-col items-center gap-7 lg:mt-10 lg:flex-row lg:gap-14">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-5">
        <h2 className="display m-0 text-[34px] font-bold leading-[1.05] tracking-[-1px] text-ink sm:text-[44px] sm:tracking-[-1.4px]">
          This is your Scout!
        </h2>
        <p className="m-0 text-[17px] font-medium leading-[1.55] text-slate-500 sm:text-[19px]">
          Here you&apos;ll type the kind of creators you&apos;re looking for and from there Noni will search through TikTok and
          Instagram to find all the ones that match your niche!
        </p>
        <Pill icon={ArrowRight} onClick={onStart} style={{ backgroundColor: accent, boxShadow: "none" }} className="max-sm:w-full">
          Find creators
        </Pill>
      </div>

      <div className="relative w-full shrink-0 rounded-[24px] border border-line bg-white p-4 shadow-card sm:p-5 lg:w-[460px]">
        <div className="mb-3 flex items-center gap-2">
          <span className="rounded-full bg-fill-quiet px-3 py-1 text-[12px] font-bold text-slate-500">Example</span>
          <span className="truncate text-[13.5px] font-semibold text-slate-400">College soccer players</span>
        </div>
        <div className="flex flex-col gap-2.5">
          {SAMPLE.map((c, i) => (
            <div key={c.handle} className={`flex items-center gap-3 rounded-[16px] border border-line bg-white px-3.5 py-3 ${i === 2 ? "max-sm:hidden" : ""}`}>
              <span
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[16px] font-bold"
                style={{ backgroundColor: c.tint, color: c.ink }}
              >
                {c.name[0]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-ink">@{c.handle}</span>
                <span className="mt-0.5 flex items-center gap-3 text-[12.5px] font-semibold text-slate-400">
                  <span>{c.on}</span>
                  <span className="inline-flex items-center gap-1">
                    <Users size={12} /> {c.followers}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Eye size={12} /> {c.views}
                  </span>
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-green-soft px-2.5 py-1 text-[12.5px] font-bold tabular-nums text-green">{c.match}% match</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
