"use client";

/* Small pieces the Analytics panes share, drawn as the app draws them:
   posters with the creator tag and the views pill, the TikTok against
   Instagram split, pill tabs, avatars and the page arrows that stand in for
   a swipe (no panel scrolls). */

import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";

import type { AAPost, AAThumb } from "@/lib/admin/app-analytics-types";

import { C, EASE, SHADOW_RAISED, fmt, gradientFor, type Platform } from "./series";

/** A page number that goes back to the first page whenever `key` changes. */
export function useKeyedPage(key: string): [number, (p: number) => void] {
  const [state, setState] = useState({ key, page: 0 });
  const page = state.key === key ? state.page : 0;
  return [page, (p: number) => setState({ key, page: p })];
}

/** The size of an element, kept current as it resizes. */
export function useSize<T extends HTMLElement>(): [RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

export function TikTokMark({ size = 16, color = C.ink }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ flexShrink: 0 }}>
      <path
        fill={color}
        d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"
      />
    </svg>
  );
}

export function InstagramMark({ size = 14, color = C.pink }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} aria-hidden style={{ flexShrink: 0 }}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1.2" fill={color} stroke="none" />
    </svg>
  );
}

const TONES = [
  [C.blueTint, C.blueDeep],
  [C.greenTint, C.green],
  [C.purpleTint, C.purple],
  [C.pinkTint, C.pink],
  ["#FDF0E1", "#C46A12"],
] as const;

export function Avatar({ name, size = 40, photo }: { name: string; size?: number; photo?: string | null }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element -- a signed storage address, not an asset of the site
    return <img src={photo} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size, background: C.card }} />;
  }
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = TONES[h % TONES.length];
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-extrabold"
      style={{ width: size, height: size, background: bg, color: fg, fontSize: Math.round(size * 0.38), letterSpacing: -0.2 }}
    >
      {initials || "?"}
    </span>
  );
}

export function PillTabs<T extends string>({ items, value, onChange, className = "" }: { items: readonly { key: T; label: string }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`flex gap-1.5 ${className}`}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <button
            key={it.key}
            type="button"
            onClick={() => onChange(it.key)}
            className="h-9 cursor-pointer rounded-full px-4 text-[14px] font-bold transition-[background-color,color,box-shadow] duration-200"
            style={{
              background: on ? C.card : "transparent",
              color: on ? C.ink : C.grey4,
              boxShadow: on ? SHADOW_RAISED : "none",
              transitionTimingFunction: EASE,
            }}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

export function Seg<T extends string>({ options, value, onChange }: { options: readonly { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex h-9 rounded-full p-[3px]" style={{ background: C.grey1 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onChange(o.key)}
            className="flex-1 cursor-pointer whitespace-nowrap rounded-full px-3 text-[13.5px] font-bold transition-[background-color,color,box-shadow] duration-200"
            style={{ background: on ? C.card : "transparent", color: on ? C.ink : C.grey4, boxShadow: on ? "0 1px 3px rgba(16,24,40,0.12)" : "none" }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Page arrows: the web's stand in for the app's swipe. */
export function Pager({ page, pages, onPage, label }: { page: number; pages: number; onPage: (p: number) => void; label?: string }) {
  if (pages <= 1) return null;
  const btn = (on: boolean): CSSProperties => ({
    width: 30,
    height: 30,
    background: on ? C.card : C.grey1,
    color: on ? C.ink : C.grey3,
    boxShadow: on ? SHADOW_RAISED : "none",
    cursor: on ? "pointer" : "default",
  });
  return (
    <div className="flex items-center gap-2">
      {label ? (
        <span className="hidden whitespace-nowrap text-[12.5px] font-semibold tabular-nums sm:inline" style={{ color: C.grey4 }}>
          {label}
        </span>
      ) : null}
      <button type="button" aria-label="Back" disabled={page <= 0} onClick={() => onPage(page - 1)} className="flex items-center justify-center rounded-full transition-colors" style={btn(page > 0)}>
        <ChevronLeft size={17} strokeWidth={2.6} />
      </button>
      <button type="button" aria-label="Next" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className="flex items-center justify-center rounded-full transition-colors" style={btn(page < pages - 1)}>
        <ChevronRight size={17} strokeWidth={2.6} />
      </button>
    </div>
  );
}

export function CreatorTag({ name, max }: { name: string; max: number }) {
  const first = name.trim().split(/\s+/)[0] || "Creator";
  return (
    <span
      className="flex h-[22px] items-center gap-1 rounded-full pl-0.5 pr-[7px]"
      style={{ maxWidth: max, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(6px)" }}
    >
      <Avatar name={name} size={18} />
      <span className="truncate text-[12px] font-bold text-white">{first}</span>
    </span>
  );
}

/** A post's own picture, filling its box: a frame of the video, or the first slide. */
export function Thumb({ thumb }: { thumb: AAThumb | null | undefined }) {
  if (!thumb) return null;
  if (thumb.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element -- a signed storage address, not an asset of the site
    return <img src={thumb.url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />;
  }
  /* The video itself, held on its first frame: only the start of the file is fetched. */
  return <video src={`${thumb.url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />;
}

/** A post's poster: its frame, or the gradient seeded by its title with the hook on it. */
export function Poster({
  post,
  width,
  height,
  radius = 10,
  views,
  rank,
  tag = true,
  onOpen,
}: {
  post: AAPost;
  width: number;
  height: number;
  radius?: number;
  /** Views shown in the pill: the post's, or what it gained in a span. */
  views: number;
  rank?: number;
  tag?: boolean;
  onOpen?: () => void;
}) {
  const hook = post.hook || post.title;
  const fs = Math.max(10, Math.min(17, Math.round(width * 0.095)));
  return (
    <button
      type="button"
      onClick={onOpen}
      title={post.title}
      className="group relative block shrink-0 cursor-pointer overflow-hidden text-left"
      style={{ width, height, borderRadius: radius, background: gradientFor(post.title) }}
    >
      <span className="absolute inset-0 transition-transform duration-300 group-hover:scale-[1.03]" style={{ background: gradientFor(post.title), transitionTimingFunction: EASE }}>
        <Thumb thumb={post.thumb} />
      </span>
      {post.thumb ? null : (
      <span
        className="absolute inset-x-0 top-[34%] px-[9%] text-center font-extrabold text-white"
        style={{
          fontSize: fs,
          lineHeight: 1.18,
          letterSpacing: -0.2,
          textShadow: "0 1px 6px rgba(0,0,0,0.35)",
          display: "-webkit-box",
          WebkitLineClamp: 4,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {hook}
      </span>
      )}
      <span className="absolute inset-x-0 bottom-0 h-[38%]" style={{ background: "linear-gradient(to top, rgba(0,0,0,0.28), rgba(0,0,0,0))" }} />
      {tag ? (
        <span className="absolute" style={{ left: rank != null ? 24 : 6, top: rank != null ? 3 : 6 }}>
          <CreatorTag name={post.creatorName} max={width - (rank != null ? 27 : 12)} />
        </span>
      ) : null}
      {rank != null ? (
        <span
          className="absolute left-1 top-[5px] flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold"
          style={{ background: rank === 1 ? C.blue : C.card, color: rank === 1 ? "#fff" : C.ink, boxShadow: SHADOW_RAISED }}
        >
          {rank}
        </span>
      ) : null}
      <span
        className="absolute bottom-[5px] left-[5px] flex h-5 items-center gap-px rounded-full pl-[3px] pr-[7px] text-[12px] font-bold tabular-nums text-white"
        style={{ background: "rgba(0,0,0,0.5)" }}
      >
        <Play size={13} fill="#fff" strokeWidth={0} className="mr-0.5" />
        {fmt(views)}
      </span>
    </button>
  );
}

function Side({ k, views, picked, onPick }: { k: "tt" | "ig"; views: number; picked: Platform; onPick: (p: Platform) => void }) {
  const on = picked === k;
  const color = k === "tt" ? C.ink : C.pink;
  const tint = k === "tt" ? C.grey2 : C.pinkTint;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={k === "tt" ? "TikTok" : "Instagram"}
      onClick={() => onPick(on ? "all" : k)}
      className="flex h-[30px] shrink-0 cursor-pointer items-center gap-[5px] rounded-full px-2.5 transition-[background-color,opacity,box-shadow] duration-200"
      style={{
        background: on ? tint : C.grey1,
        boxShadow: on ? `inset 0 0 0 1.5px ${color}` : "none",
        opacity: picked === "all" || on ? 1 : 0.45,
      }}
    >
      {k === "tt" ? <TikTokMark size={15} /> : <InstagramMark size={14} />}
      <span className="text-[12.5px] font-bold tabular-nums" style={{ color: C.ink }}>
        {fmt(views)}
      </span>
    </button>
  );
}

export function PlatformSplit({ tiktok, instagram, picked, onPick }: { tiktok: number; instagram: number; picked: Platform; onPick: (p: Platform) => void }) {
  const total = tiktok + instagram;
  const share = total > 0 ? tiktok / total : 0.5;
  const none = total <= 0;
  return (
    <div className="flex h-[30px] items-center gap-2">
      <Side k="tt" views={tiktok} picked={picked} onPick={onPick} />
      <div className="flex h-[5px] flex-1 gap-0.5">
        <span
          className="rounded-full transition-[flex-grow,opacity] duration-500"
          style={{ flexGrow: Math.max(0.02, share), flexBasis: 0, background: none ? C.grey2 : C.ink, opacity: picked === "ig" ? 0.25 : 1, transitionTimingFunction: EASE }}
        />
        <span
          className="rounded-full transition-[flex-grow,opacity] duration-500"
          style={{ flexGrow: Math.max(0.02, 1 - share), flexBasis: 0, background: none ? C.grey2 : C.pink, opacity: picked === "tt" ? 0.25 : 1, transitionTimingFunction: EASE }}
        />
      </div>
      <Side k="ig" views={instagram} picked={picked} onPick={onPick} />
    </div>
  );
}

export function Card({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`rounded-2xl bg-white ${className}`} style={{ boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 6px 16px rgba(16,24,40,0.06)", ...style }}>
      {children}
    </div>
  );
}

export function openPost(p: AAPost) {
  if (p.url) window.open(p.url, "_blank", "noopener,noreferrer");
}
