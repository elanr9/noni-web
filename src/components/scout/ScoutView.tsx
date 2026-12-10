"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Play,
  Plus,
  RotateCw,
  Search,
  Send,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { coverSrc, faceSrc } from "@/lib/scout-thumbs";
import { refreshScout, requestScout, saveScoutSender, scoutSender, startScout, updateScoutCreator } from "@/app/admin/scout/actions";
import { Card, Chip, Modal, PageHead, Pill, SortDropdown } from "@/components/kit";
import {
  ACTIVE_RUN,
  NO_FILTERS,
  SCOUT_SORTS,
  SIZE_BANDS,
  compact,
  dmUrl,
  filterCount,
  matchesText,
  searchText,
  lastPosted,
  passes,
  perWeek,
  phoneLabel,
  profileUrl,
  rankOf,
  scoutMessage,
  sortScout,
  whoFrom,
  type ScoutCreator,
  type ScoutData,
  type ScoutFilters,
  type ScoutSearch,
  type ScoutSender,
  searchFromFilters,
  type ScoutPlatform,
  type ScoutSort,
  type ScoutStatus,
} from "@/lib/scout";
import { ScoutIntro } from "@/components/scout/ScoutIntro";
import { ScoutSearching } from "@/components/scout/ScoutSearching";

/* Scout: creators Noni found for this company. One screen, no scroll:
   a run's progress on top, then the board paged (eight on a laptop), sorted
   and filtered by what a company picks on: size, how often they post,
   engagement, who they are.
   A card opens the person in a pop up with the first message filled in
   from one template; Send copies it and opens their messages, so the
   company sends it from its own account. */

const TABS = [
  /* Someone already messaged stays where they were, with a small Messaged tag. */
  { key: "match", label: "Matches", has: ["match", "contacted", "replied"] },
  { key: "applied", label: "Applied", has: ["applied"] },
  { key: "skipped", label: "Skipped", has: ["skipped", "passed"] },
] as const satisfies ReadonlyArray<{ key: string; label: string; has: readonly ScoutStatus[] }>;
type TabKey = (typeof TABS)[number]["key"];

/* The board never scrolls and never clips: it measures the room it has and
   lays out whole cards. A laptop gets 4 across and 2 down, eight a page; a
   narrow window or a phone gets fewer across, as many rows as fit. */
const CARD_MIN = 164;
const GAP = 12;
/* What a card needs under its videos (handle, numbers, the sentence on why
   they fit, button). */
const CARD_TEXT = 122;
const VIDEO_SHAPE = 9 / 16;

/* rowMax: the tallest a card gets, so its three videos keep a video's shape
   instead of stretching into slivers when the room is taller than the cards. */
type Board = { cols: number | null; rows: number | null; perPage: number; rowMax: number | null };

function useBoard(node: HTMLDivElement | null): Board {
  const [board, setBoard] = useState<Board>({ cols: null, rows: null, perPage: 8, rowMax: null });
  useEffect(() => {
    if (!node) return;
    const measure = () => {
      const cols = Math.max(1, Math.min(4, Math.floor((node.clientWidth + GAP) / (CARD_MIN + GAP))));
      /* Rows: the count whose videos sit closest to a video's own shape,
         more cards winning a near tie. Four across stops at two rows. */
      const coverW = ((node.clientWidth - (cols - 1) * GAP) / cols - 12 - 8) / 3;
      let rows = 1;
      let best = Infinity;
      for (let r = 1; r <= (cols === 4 ? 2 : 3); r++) {
        const h = (node.clientHeight - (r - 1) * GAP) / r - CARD_TEXT;
        if (r > 1 && h < 70) break;
        const off = h > 0 ? Math.abs(Math.log(coverW / h / VIDEO_SHAPE)) - r * 0.05 : 99;
        if (off < best) {
          best = off;
          rows = r;
        }
      }
      const rowMax = Math.round(CARD_TEXT + coverW / 0.4);
      const perPage = cols * rows;
      setBoard((b) =>
        b.cols === cols && b.rows === rows && b.perPage === perPage && b.rowMax === rowMax ? b : { cols, rows, perPage, rowMax },
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [node]);
  return board;
}

function PlatformMark({ platform, size = 13, light = false }: { platform: ScoutPlatform; size?: number; light?: boolean }) {
  return platform === "tiktok" ? (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="TikTok" className={`shrink-0 ${light ? "fill-white" : "fill-ink"}`}>
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.77.12V9.77a5.7 5.7 0 0 0-.77-.05 5.68 5.68 0 1 0 5.68 5.68V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3a4.3 4.3 0 0 1-3.24-1.48Z" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Instagram" className={`shrink-0 fill-none ${light ? "stroke-white" : "stroke-ink"}`} strokeWidth={2.2}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" className={light ? "fill-white" : "fill-ink"} />
    </svg>
  );
}

function Face({ c, size }: { c: ScoutCreator; size: number }) {
  /* Their profile picture; when the platform will not give one, the kept
     copy, then the cover of their newest video, so a face shows before a letter does. */
  const [miss, setMiss] = useState(0);
  const letter = (c.name || c.handle).replace(/[^a-z0-9]/i, "").slice(0, 1).toUpperCase() || "?";
  const first = c.videos[0]?.url ? coverSrc(c.videos[0].url) : null;
  const tries = [faceSrc(c.platform, c.handle, c.avatar_url), c.platform === "tiktok" ? c.avatar_url : null, first].filter((x): x is string => Boolean(x));
  const src = tries[miss] ?? null;
  return src ? (
    /* Straight from the platform, so not through the image optimizer. */
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setMiss((n) => n + 1)}
      className="shrink-0 rounded-full bg-fill-quiet object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-fill-quiet text-[13px] font-bold text-slate-500"
      style={{ width: size, height: size }}
    >
      {letter}
    </span>
  );
}

function Cover({ url, views, className = "" }: { url: string; views: number | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  /* Asked of the platform when shown; no copy of it is kept. */
  const cover = coverSrc(url);
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`group/cover relative block overflow-hidden rounded-[10px] bg-fill-quiet ${className}`}
    >
      {cover && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={cover}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover/cover:scale-105"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-slate-300">
          <Play size={18} />
        </span>
      )}
      {views !== null ? (
        <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded-full bg-black/55 px-1.5 py-[1px] text-[10.5px] font-bold text-white">
          <Play size={8} className="fill-white" />
          {compact(views)}
        </span>
      ) : null}
    </a>
  );
}

function scoreTone(score: number | null): "green" | "blue" | "slate" {
  if (score === null) return "slate";
  return score >= 80 ? "green" : score >= 60 ? "blue" : "slate";
}
const SCORE_INK = { green: "text-green", blue: "text-blue-700", slate: "text-slate-500" } as const;

/* Which number the current sort is ranking on, so the card can light it. */
const SORT_STAT: Record<ScoutSort, "followers" | "posts" | "engagement" | null> = {
  Best: null,
  Smallest: "followers",
  Biggest: "followers",
  "Most active": "posts",
  "Most engaged": "engagement",
};

/* The card's numbers on one line: the three Scout knows, never an empty
   slot. One that does not fit wraps out of sight whole instead of cut off. */
function StatLine({ c, lit, accent }: { c: ScoutCreator; lit: "followers" | "posts" | "engagement" | null; accent: string }) {
  const cells = [
    { key: "followers", value: c.followers !== null ? compact(c.followers) : "", label: "followers" },
    { key: "posts", value: perWeek(c.posts_per_week), label: "a week" },
    { key: "engagement", value: c.engagement_rate !== null ? `${c.engagement_rate}%` : "", label: "engaged" },
    { key: "views", value: c.median_views !== null ? compact(c.median_views) : "", label: "views" },
  ]
    .filter((x) => x.value)
    .slice(0, 3);
  if (!cells.length) return null;
  return (
    <div className="flex h-[18px] flex-wrap items-baseline gap-x-3 overflow-hidden whitespace-nowrap text-[12px] font-medium leading-[18px] text-slate-400">
      {cells.map((x) => (
        <span key={x.key} className="shrink-0">
          <span className="text-[13.5px] font-bold tabular-nums text-ink" style={lit === x.key ? { color: accent } : undefined}>
            {x.value}
          </span>{" "}
          {x.label}
        </span>
      ))}
    </div>
  );
}

function ago(iso: string | null): string {
  if (!iso) return "";
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d}d ago`;
}

/* ------------------------------------------------------------------ card */

/** Why they fit, whole: the type steps down until the sentence fits its
    three lines, and again whenever the card changes width. */
function Why({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = 12;
      el.style.fontSize = `${size}px`;
      while (size > 8 && el.scrollHeight > el.clientHeight + 1) {
        size -= 0.5;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);
  return (
    <p ref={ref} className="m-0 h-[45px] overflow-hidden text-[12px] font-medium leading-[15px] text-slate-500">
      {text}
    </p>
  );
}

function messaged(c: ScoutCreator): boolean {
  return c.status === "contacted" || c.status === "replied";
}

/** The one mark that says this person was already reached out to. */
function Messaged() {
  return (
    <span className="inline-flex shrink-0 items-center gap-[3px] rounded-full bg-green-soft px-[7px] py-[2px] text-[10.5px] font-bold leading-[14px] tracking-normal text-green">
      <Check size={10} strokeWidth={3.5} />
      Messaged
    </span>
  );
}

/* A card is the person and nothing to press: their videos, their face and
   handle, their numbers, why they fit. Everything to do is in the pop up. */
function CreatorCard({
  c,
  accent,
  lit,
  onOpen,
}: {
  c: ScoutCreator;
  accent: string;
  lit: "followers" | "posts" | "engagement" | null;
  onOpen: () => void;
}) {
  const covers = c.videos.slice(0, 3);
  const rank = rankOf(c);
  const note = c.status === "joined" ? `Joined ${ago(c.joined_at)}` : c.source === "link" ? "Join link" : null;

  return (
    <Card pad={0} lift onClick={onOpen} className="relative flex h-full min-h-0 cursor-pointer flex-col overflow-hidden [container-type:inline-size]">
      <div className="relative grid min-h-0 flex-1 grid-cols-3 gap-1 p-1.5 pb-0">
        {covers.length ? (
          covers.map((v) => <Cover key={v.url} url={v.url} views={v.views} className="h-full" />)
        ) : (
          <span className="col-span-3 flex items-center justify-center rounded-[10px] bg-fill-quiet">
            <Face c={c} size={56} />
          </span>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-1.5 px-3 pb-3 pt-2.5">
        <div className="flex items-center gap-2.5">
          <Face c={c} size={32} />
          <div className="flex min-w-0 flex-1 flex-col">
            {/* The whole handle on one line: a long one is set smaller to fit
                the card's own width (less the face, the mark, the score and the padding). */}
            <span
              className="flex items-center gap-1.5 font-bold leading-[19px] text-ink"
              style={{ fontSize: `clamp(8.5px, calc((100cqw - ${messaged(c) ? 186 : 116}px) / ${(c.handle.length + 1) * 0.6}), 14px)` }}
            >
              <PlatformMark platform={c.platform} />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">@{c.handle}</span>
              {messaged(c) ? <Messaged /> : null}
              {rank !== null ? <span className={`shrink-0 text-[13px] tabular-nums ${SCORE_INK[scoreTone(rank)]}`}>{rank}</span> : null}
            </span>
            <div className="h-[18px]">
              {note ? (
                <span className="text-[12px] font-medium leading-[18px] text-slate-400">{note}</span>
              ) : (
                <StatLine c={c} lit={lit} accent={accent} />
              )}
            </div>
          </div>
        </div>
        {/* Why they fit, the whole sentence, never cut: three lines of room,
            the same on every card, and a long one is set smaller until it fits. */}
        <Why text={c.why ?? ""} />
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ detail */

/* Asked once, the first time someone is opened: the number creators text
   back, and the sender's title when they want one in the message. */
function SenderForm({ sender, accent, onSaved }: { sender: ScoutSender | null; accent: string; onSaved: (s: ScoutSender) => void }) {
  const [phone, setPhone] = useState(sender?.phone ? phoneLabel(sender.phone) : "");
  const [title, setTitle] = useState(sender?.title ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await saveScoutSender({ phone, title });
    setBusy(false);
    if (!r.ok) setError(r.error);
    else onSaved(r.sender);
  };
  const field = "box-border h-[46px] w-full rounded-[14px] border border-transparent bg-fill-quiet px-4 text-[14.5px] font-semibold text-ink outline-none placeholder:text-slate-400 focus:border-line focus:bg-white";
  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col justify-end gap-2.5">
      <div className="flex gap-2.5">
        <input aria-label="Your phone" autoFocus inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Your phone" className={field} />
        <input aria-label="Your title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Your title" className={field} />
      </div>
      {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
      <Pill loading={busy} disabled={phone.replace(/\D/g, "").length < 10} onClick={save} style={{ backgroundColor: accent, boxShadow: "none" }}>
        Save
      </Pill>
    </div>
  );
}

function CreatorModal({
  c,
  accent,
  draft,
  sender,
  onSender,
  onClose,
  onSaveDm,
  onMove,
}: {
  c: ScoutCreator;
  accent: string;
  /** The message as the template fills it in for them; empty until the sender's phone is known. */
  draft: string;
  sender: ScoutSender | null;
  onSender: (s: ScoutSender) => void;
  onClose: () => void;
  onSaveDm: (dm: string) => void;
  onMove: (status: ScoutStatus) => void;
}) {
  /* A message the manager changed for this person is kept. One Noni wrote
     before the template (those carry a {link}) is not. */
  const kept = c.dm && !c.dm.includes("{link}") ? c.dm : "";
  const start = kept || draft;
  const [dm, setDmText] = useState(start);
  const [sent, setSent] = useState(false);
  const [editing, setEditing] = useState(false);
  const dirty = dm.trim() !== start.trim();
  const rank = rankOf(c);
  const ready = Boolean(sender?.phone) && !editing;
  /* The whole message in sight, never scrolled: the box takes the room the
     pop up has, and the type steps down until every word fits it. */
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      let size = 14.5;
      el.style.fontSize = `${size}px`;
      while (size > 10.5 && el.scrollHeight > el.clientHeight + 1) {
        size -= 0.5;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [dm, ready]);

  const [copied, setCopied] = useState<boolean | null>(null);
  const send = () => {
    if (dirty) onSaveDm(dm);
    /* Copied in the click itself, and said so: the note is there when they come back from the other tab. */
    const write = navigator.clipboard?.writeText(dm.trim());
    if (write) write.then(() => setCopied(true), () => setCopied(false));
    else setCopied(false);
    window.open(dmUrl(c.platform, c.handle), "_blank", "noopener");
    // Opening their messages is not sending: they only move once marked sent.
    setSent(true);
  };

  const covers = c.videos.filter((v) => coverSrc(v.url)).slice(0, 6);
  const tall = covers.length > 3;
  const numbers =
    c.source === "link"
      ? []
      : [
          { value: c.followers !== null ? compact(c.followers) : "", label: "Followers" },
          { value: perWeek(c.posts_per_week), label: "A week" },
          { value: c.engagement_rate !== null ? `${c.engagement_rate}%` : "", label: "Engaged" },
          { value: c.median_views !== null ? compact(c.median_views) : "", label: "Views" },
          { value: lastPosted(c.last_post_at), label: "Last post" },
        ].filter((x) => x.value);
  const canSend = c.status === "match" || c.status === "contacted" || c.status === "replied";
  const round = "flex h-[46px] w-[46px] cursor-pointer items-center justify-center rounded-full border-none transition-transform active:scale-95";

  return (
    <Modal onClose={() => { if (dirty && ready) onSaveDm(dm); onClose(); }} width={covers.length ? 900 : 520}>
      {/* Sized from the window, so nothing inside ever scrolls: a phone gets one
          row of videos over the person, a laptop the videos beside them. */}
      <div
        className={
          covers.length
            ? "flex h-[calc(100dvh-84px)] max-h-[780px] flex-col gap-4 md:max-h-none md:grid md:h-[min(520px,calc(100dvh-84px))] md:grid-cols-[350px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] md:gap-6"
            : "flex h-[min(460px,calc(100dvh-84px))] flex-col"
        }
      >
        {covers.length ? (
          <div className={`grid shrink-0 grid-cols-3 gap-1.5 md:min-h-0 [@media(max-height:760px)]:max-md:hidden ${tall ? "md:grid-rows-2" : "md:self-start"}`}>
            {covers.map((v, i) => (
              <Cover
                key={v.url}
                url={v.url}
                views={v.views}
                className={`${i > 2 ? "max-md:hidden" : ""} ${tall ? "aspect-square md:aspect-auto md:h-full" : "aspect-square md:aspect-[9/16]"}`}
              />
            ))}
          </div>
        ) : null}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col [container-type:inline-size]">
          <div className="flex shrink-0 items-center gap-4 md:pr-11">
            <Face c={c} size={64} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2.5">
                <a
                  href={profileUrl(c.platform, c.handle)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-0 items-center gap-1.5 font-bold tracking-[-0.3px] text-ink no-underline hover:underline"
                  style={{ fontSize: `clamp(12px, calc((100cqw - ${messaged(c) ? 236 : 160}px) / ${(c.handle.length + 1) * 0.62}), 20px)` }}
                >
                  <PlatformMark platform={c.platform} size={16} />
                  <span className="min-w-0 [overflow-wrap:anywhere]">@{c.handle}</span>
                </a>
                {messaged(c) ? <span className="self-center"><Messaged /></span> : null}
                {rank !== null ? <span className={`text-[16px] font-bold tabular-nums ${SCORE_INK[scoreTone(rank)]}`}>{rank}</span> : null}
              </span>
              {c.name && c.name !== c.handle ? <span className="mt-0.5 block text-[13.5px] font-semibold text-slate-400">{c.name}</span> : null}
            </span>
          </div>

          {numbers.length ? (
            <div className="mt-4 flex shrink-0 border-y border-line py-3">
              {numbers.map((x) => (
                <span key={x.label} className="flex min-w-0 flex-1 flex-col border-l border-line pl-3.5 first:border-l-0 first:pl-0">
                  <span className="text-[19px] font-bold tabular-nums leading-[1.2] tracking-[-0.3px] text-ink">{x.value}</span>
                  <span className="mt-0.5 text-[11.5px] font-semibold text-slate-400">{x.label}</span>
                </span>
              ))}
            </div>
          ) : null}

          {c.why ? <p className="m-0 mt-3.5 shrink-0 text-[15px] max-md:hidden font-semibold leading-[1.4] text-ink">{c.why}</p> : null}

          {canSend && !ready ? (
            <SenderForm
              sender={sender}
              accent={accent}
              onSaved={(s) => {
                setEditing(false);
                onSender(s);
              }}
            />
          ) : null}

          {canSend && ready ? (
            <textarea
              ref={box}
              aria-label="Message"
              value={dm}
              onChange={(e) => setDmText(e.target.value)}
              rows={7}
              className="mt-4 box-border min-h-0 w-full flex-1 resize-none rounded-[18px] border border-transparent bg-fill-quiet px-4 py-3.5 text-[14.5px] font-semibold leading-[1.5] text-ink outline-none transition-colors focus:border-line focus:bg-white"
            />
          ) : null}
          {!canSend ? <div className="flex-1" /> : null}

          {canSend && ready && copied !== null ? (
            <p role="status" className={`m-0 mt-3 flex shrink-0 items-center justify-center gap-1.5 text-[13.5px] font-bold ${copied ? "text-green" : "text-danger"}`}>
              {copied ? <Check size={15} strokeWidth={3} /> : null}
              {copied ? "Copied to clipboard" : "Could not copy. Select the message and copy it."}
            </p>
          ) : null}

          {/* What there is to do, in the middle of the bottom edge. */}
          {ready || !canSend ? (
            <div className="relative mt-3.5 flex min-h-[46px] shrink-0 items-center justify-center gap-2.5">
              {c.status === "match" && !sent ? (
                <button
                  type="button"
                  onClick={() => onMove("skipped")}
                  className="absolute left-0 cursor-pointer border-none bg-transparent px-1 text-[13.5px] font-bold text-slate-400 hover:text-ink"
                >
                  Skip
                </button>
              ) : null}
              {canSend && sent && c.status === "match" ? (
                <Pill icon={Check} onClick={() => onMove("contacted")} style={{ backgroundColor: accent, boxShadow: "none" }}>
                  Mark sent
                </Pill>
              ) : null}
              {canSend && !(sent && c.status === "match") ? (
                <>
                  <span className="mr-1 text-[15px] font-bold text-ink">Send</span>
                  <button type="button" aria-label={c.platform === "tiktok" ? "Send on TikTok" : "Send on Instagram"} onClick={send} className={round} style={{ backgroundColor: accent }}>
                    <PlatformMark platform={c.platform} size={21} light />
                  </button>
                </>
              ) : null}
              {canSend ? (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="absolute right-0 cursor-pointer border-none bg-transparent px-1 text-[13.5px] font-bold text-slate-400 hover:text-ink"
                >
                  {phoneLabel(sender?.phone ?? "")}
                </button>
              ) : null}
              {c.status === "applied" ? (
                <>
                  <Pill icon={Check} onClick={() => onMove("joined")} style={{ backgroundColor: accent, boxShadow: "none" }}>
                    Accept
                  </Pill>
                  <Pill variant="quiet" onClick={() => onMove("passed")}>
                    Pass
                  </Pill>
                </>
              ) : null}
              {c.status === "skipped" || c.status === "passed" ? (
                <Pill variant="quiet" icon={Undo2} onClick={() => onMove("match")}>
                  Back to matches
                </Pill>
              ) : null}
              {c.status === "joined" ? <Chip tone="green">Joined {ago(c.joined_at)}</Chip> : null}
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ filters */

const FILTER_GROUPS = [
  { key: "platform", label: "Platform", options: [["tiktok", "TikTok"], ["instagram", "Instagram"]] },
  { key: "size", label: "Followers", options: SIZE_BANDS.map((b) => [b.key, b.label]) },
  { key: "activity", label: "Posting", options: [["week", "Posted this week"], ["often", "3 or more a week"]] },
  { key: "kind", label: "Type", options: [["ugc", "UGC"], ["creator", "Creator"], ["niche", "In the niche"]] },
  { key: "gender", label: "Gender", options: [["female", "Women"], ["male", "Men"]] },
  { key: "age", label: "Age", options: [["18-24", "18 to 24"], ["25-34", "25 to 34"], ["35+", "35 and up"]] },
  { key: "more", label: "More", options: [["camera", "On camera"], ["email", "Has email"]] },
] as const satisfies ReadonlyArray<{ key: keyof ScoutFilters; label: string; options: ReadonlyArray<readonly [string, string]> }>;

function FilterPanel({
  filters,
  onChange,
  count,
  accent,
  onClose,
  onFindMore,
  finding,
}: {
  filters: ScoutFilters;
  onChange: (f: ScoutFilters) => void;
  /** People left on the open tab with these filters. */
  count: number;
  accent: string;
  onClose: () => void;
  /** Starts a search for the people these filters ask for; absent while one is running. */
  onFindMore?: () => void;
  finding: boolean;
}) {
  const toggle = (group: keyof ScoutFilters, value: string) => {
    const cur = filters[group] as string[];
    onChange({ ...filters, [group]: cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value] } as ScoutFilters);
  };
  return (
    <Modal title="Filters" onClose={onClose} width={600}>
      <div className="flex flex-col gap-4">
        {FILTER_GROUPS.map((g) => (
          <div key={g.key} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <span className="w-[84px] shrink-0 text-[12px] font-semibold text-slate-400">{g.label}</span>
            <div className="flex flex-wrap gap-1.5">
              {g.options.map(([value, label]) => {
                const on = (filters[g.key] as string[]).includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(g.key, value)}
                    className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[13.5px] font-bold transition-[transform,colors] active:scale-95 ${
                      on ? "border-ink bg-ink text-white" : "border-line bg-white text-slate-500 hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <div className="mt-1 flex items-center gap-2.5">
          <Pill variant="quiet" disabled={filterCount(filters) === 0} onClick={() => onChange(NO_FILTERS)}>
            Clear
          </Pill>
          {onFindMore && filterCount(filters) > 0 ? (
            <Pill variant="tint" icon={Search} loading={finding} onClick={onFindMore}>
              Find more
            </Pill>
          ) : null}
          <Pill onClick={onClose} className="flex-1" style={{ backgroundColor: accent, boxShadow: "none" }}>
            Show {count.toLocaleString()}
          </Pill>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ new search */

function SearchForm({
  accent,
  initialBrief,
  onStarted,
  companyId,
  compactLayout = false,
}: {
  accent: string;
  initialBrief: string;
  onStarted: (d: ScoutData) => void;
  companyId?: string;
  compactLayout?: boolean;
}) {
  const [brief, setBrief] = useState(initialBrief);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* One question, who should post. Every search covers TikTok and Instagram
     and creators of any size; nothing else is asked (owner, 2026-12-07). */
  const go = async () => {
    setBusy(true);
    setError(null);
    const r = await startScout({
      companyId,
      brief,
      platforms: ["tiktok", "instagram"],
      seeds: [],
      minFollowers: null,
      maxFollowers: null,
    });
    setBusy(false);
    if (!r.ok) setError(r.error);
    else onStarted(r.data);
  };

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-[7px]">
        <span className="text-[12px] font-semibold text-slate-400">Who should post for you?</span>
        <textarea
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          rows={compactLayout ? 2 : 3}
          placeholder="College athletes who film their training"
          className="box-border w-full resize-none rounded-ops-sm border border-line bg-white px-3.5 py-3 text-[15px] font-semibold text-ink outline-none focus:border-blue-500"
        />
      </label>
      {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
      <Pill icon={Search} loading={busy} onClick={go} style={{ backgroundColor: accent, boxShadow: "none" }}>
        Find creators
      </Pill>
    </div>
  );
}

/* ------------------------------------------------------------------ saved searches */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function day(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/* A company asks for its next search; Noni runs it. One box, one button. */
function RequestForm({ accent, onSent }: { accent: string; onSent: (d: ScoutData) => void }) {
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    const r = await requestScout({ brief });
    setBusy(false);
    if (!r.ok) setError(r.error);
    else onSent(r.data);
  };
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-[7px]">
        <span className="text-[12px] font-semibold text-slate-400">Who should post for you?</span>
        <textarea
          autoFocus
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          rows={3}
          placeholder="College athletes who film their training"
          className="box-border w-full resize-none rounded-ops-sm border border-line bg-white px-3.5 py-3 text-[15px] font-semibold text-ink outline-none focus:border-blue-500"
        />
      </label>
      {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
      <Pill icon={Send} loading={busy} disabled={brief.trim().length < 3} onClick={go} style={{ backgroundColor: accent, boxShadow: "none" }}>
        Send request
      </Pill>
    </div>
  );
}

/* Every search the company ran, kept like saved chats: the next search on
   top, newest first, one tap opens its people. A row across the top on a phone. */
function SearchRail({
  searches,
  selected,
  onSelect,
  onNew,
  newLabel,
  canSearch,
  matches,
  accent,
}: {
  searches: ScoutSearch[];
  selected: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  newLabel: string;
  canSearch: boolean;
  matches: Map<string, number>;
  accent: string;
}) {
  return (
    <nav className="-mx-1 flex shrink-0 gap-1.5 overflow-x-auto px-1 pb-3 [scrollbar-width:none] lg:mx-0 lg:mr-5 lg:w-[228px] lg:flex-col lg:overflow-x-visible lg:px-0 lg:pb-0">
      <button
        type="button"
        disabled={!canSearch}
        onClick={onNew}
        className="flex shrink-0 cursor-pointer items-center gap-2 rounded-[14px] border-none px-3.5 py-2.5 text-[14px] font-bold text-white transition-transform active:scale-[0.98] disabled:cursor-default disabled:opacity-45 lg:mb-2"
        style={{ backgroundColor: accent }}
      >
        <Plus size={16} strokeWidth={2.6} />
        <span className="whitespace-nowrap">{newLabel}</span>
      </button>
      <div className="flex gap-1.5 lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-0.5 lg:overflow-y-auto">
        {searches.map((s) => {
          const on = s.id === selected;
          const going = ACTIVE_RUN.includes(s.last.status);
          const n = matches.get(s.id) ?? 0;
          const meta = going ? "Searching" : s.last.status === "failed" && n === 0 ? "Stopped" : `${n.toLocaleString()} ${n === 1 ? "match" : "matches"}`;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect(s.id)}
              className={`flex shrink-0 cursor-pointer flex-col items-start gap-0.5 rounded-[12px] border-none px-3.5 py-2.5 text-left transition-colors lg:w-full ${
                on ? "bg-white shadow-card" : "bg-transparent hover:bg-fill-quiet max-lg:bg-fill-quiet"
              }`}
            >
              <span className={`whitespace-nowrap text-[14px] font-bold leading-[19px] lg:whitespace-normal ${on ? "text-ink" : "text-slate-600"}`}>{s.title}</span>
              <span className="flex items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold text-slate-400">
                {going ? <span className="om-spinner !h-[9px] !w-[9px]" /> : null}
                {day(s.created_at)} · {meta}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* ------------------------------------------------------------------ view */

/* The search whose outcome note was closed, remembered in this browser. */
const CLOSED_RUN = "scout-closed-run";
const closedListeners = new Set<() => void>();
function onClosedRun(f: () => void): () => void {
  closedListeners.add(f);
  return () => void closedListeners.delete(f);
}
function readClosedRun(): string | null {
  try {
    return window.localStorage.getItem(CLOSED_RUN);
  } catch {
    return null;
  }
}

export function ScoutView({
  initial,
  companyId,
  initialOpen = null,
  initialSender = null,
}: {
  initial: ScoutData;
  companyId?: string;
  origin: string;
  /** Dev preview only: a creator to open on load. */
  initialOpen?: string | null;
  /** Dev preview only, where there is no session to read the sender from. */
  initialSender?: ScoutSender | null;
}) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<TabKey>("match");
  const [boardNode, setBoardNode] = useState<HTMLDivElement | null>(null);
  const { perPage: PER_PAGE, rows, cols, rowMax } = useBoard(boardNode);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [searching, setSearching] = useState(false);
  const [sort, setSort] = useState<ScoutSort>("Best");
  const [filters, setFilters] = useState<ScoutFilters>(NO_FILTERS);
  const [filtering, setFiltering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /* The last search's outcome, shown small until it is closed. */
  const closedRun = useSyncExternalStore(onClosedRun, readClosedRun, () => null);

  const accent = data.color ?? "#1BA6EE";
  /* Any search of the company still going: one runs at a time. */
  const running = Boolean(data.run && ACTIVE_RUN.includes(data.run.status));
  /* Three searches a month per company. Noni (ops, which passes a company)
     can always run another. */
  /* Ops (which passes a company) can always run another and sees the board
     as one. A company gets three a month, and its saved searches list shows
     once it has run a second. */
  const ops = Boolean(companyId);
  /* A company starts its first search itself. After that it asks for the
     next one (one open request at a time) and Noni runs it from ops. */
  const fresh = data.creators.length === 0 && data.searches.every((s) => s.last.status === "failed");
  const canSearch = !running && (ops || fresh);
  const asks = !ops && !fresh;
  const canOpenNew = asks ? !running && !data.request : canSearch;
  const newLabel = asks ? (data.request ? "Search requested" : "Request new search") : ops && data.request ? "Run requested search" : "New search";
  const showRail = !ops && data.searches.length > 1;

  /* The saved search on screen, newest until another is picked. */
  const [picked, setPicked] = useState<string | null>(null);
  const newest = data.searches[0] ?? null;
  const selSearch = showRail ? (data.searches.find((x) => x.id === picked) ?? newest) : null;
  const selRun = selSearch ? selSearch.last : data.run;
  const selRunning = Boolean(selRun && ACTIVE_RUN.includes(selRun.status));
  const searchOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of data.searches) for (const id of x.runIds) m.set(id, x.id);
    return m;
  }, [data.searches]);
  /* Matches in each saved search, for the list. */
  const matchCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of data.creators) {
      const sid = c.run_id ? searchOf.get(c.run_id) : undefined;
      if (sid && c.status === "match") m.set(sid, (m.get(sid) ?? 0) + 1);
    }
    return m;
  }, [data.creators, searchOf]);
  /* This search's people, plus anyone who came through the join link. */
  const scoped = useMemo(
    () => (selSearch ? data.creators.filter((c) => !c.run_id || searchOf.get(c.run_id) === selSearch.id) : data.creators),
    [data.creators, searchOf, selSearch],
  );

  const pull = useCallback(async () => {
    const r = await refreshScout(companyId);
    if (r.ok) setData(r.data);
  }, [companyId]);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(pull, 5000);
    return () => window.clearInterval(t);
  }, [running, pull]);

  /* A search that just finished: its creators all come in at once, in one
     slow fade. */
  const [arrived, setArrived] = useState(false);
  const wasRunning = useRef(selRunning);
  useEffect(() => {
    if (wasRunning.current && !selRunning) {
      const on = window.setTimeout(() => setArrived(true), 0);
      const off = window.setTimeout(() => setArrived(false), 2200);
      wasRunning.current = selRunning;
      return () => {
        window.clearTimeout(on);
        window.clearTimeout(off);
      };
    }
    wasRunning.current = selRunning;
  }, [selRunning]);

  const last = selRun;
  const outcome =
    !last || selRunning || !canSearch || closedRun === last.id
      ? null
      : last.status === "failed"
        ? "Search stopped"
        : last.status === "done" && (last.counts.matches ?? 0) === 0
          ? "No one new"
          : null;
  const closeOutcome = () => {
    if (!last) return;
    try {
      window.localStorage.setItem(CLOSED_RUN, last.id);
    } catch {}
    closedListeners.forEach((f) => f());
  };

  const nFilters = filterCount(filters);
  const [finding, setFinding] = useState(false);
  /* Typing narrows the board at once. */
  const [query, setQuery] = useState("");
  const typed = query.trim();
  const haystacks = useMemo(() => new Map(scoped.map((c) => [c.id, searchText(c)])), [scoped]);

  /* A new search for exactly the people the filters ask for. The filters
     stay on, so the matches land in this view as they are vetted. */
  const findMore = async () => {
    if (finding || !canSearch) return;
    setFinding(true);
    setError(null);
    const r = await startScout({
      companyId,
      brief: typed || ((selSearch ?? newest)?.brief ?? ""),
      seeds: [],
      ...searchFromFilters(filters),
      searchId: (selSearch ?? newest)?.id,
    });
    setFinding(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setData(r.data);
    setFiltering(false);
    setTab("match");
    setPage(0);
  };

  /* Filters narrow every tab, so the counts say what is left. */
  const kept = useMemo(
    () =>
      nFilters || typed
        ? scoped.filter((c) => (!nFilters || passes(c, filters)) && (!typed || matchesText(haystacks.get(c.id) ?? "", typed)))
        : scoped,
    [scoped, filters, nFilters, typed, haystacks],
  );

  const counts = useMemo(() => {
    const m = {} as Record<TabKey, number>;
    for (const t of TABS) m[t.key] = kept.filter((c) => (t.has as readonly ScoutStatus[]).includes(c.status)).length;
    return m;
  }, [kept]);

  const list = useMemo(() => {
    const t = TABS.find((x) => x.key === tab)!;
    const rows = kept.filter((c) => (t.has as readonly ScoutStatus[]).includes(c.status));
    return sortScout(rows, sort);
  }, [kept, tab, sort]);

  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const safePage = Math.min(page, pages - 1);
  const shown = list.slice(safePage * PER_PAGE, safePage * PER_PAGE + PER_PAGE);
  const openCreator = data.creators.find((c) => c.id === open) ?? null;

  /* Left and right arrows turn the page. */
  const layered = Boolean(open) || searching || filtering;
  useEffect(() => {
    if (layered || pages < 2) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable))) return;
      if (e.key === "ArrowRight") setPage((p) => Math.min(pages - 1, Math.min(p, pages - 1) + 1));
      if (e.key === "ArrowLeft") setPage((p) => Math.max(0, Math.min(p, pages - 1) - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [layered, pages]);

  const move = async (id: string, status: ScoutStatus) => {
    const now = new Date().toISOString();
    setData((d) => ({
      ...d,
      creators: d.creators.map((c) =>
        c.id === id
          ? { ...c, status, contacted_at: status === "contacted" && !c.contacted_at ? now : c.contacted_at, joined_at: status === "joined" ? now : c.joined_at }
          : c,
      ),
    }));
    const r = await updateScoutCreator({ companyId, id, status });
    if (!r.ok) {
      setError(r.error);
      void pull();
    }
  };

  /* Who the message is from, read once. */
  const [sender, setSender] = useState<ScoutSender | null>(initialSender);
  useEffect(() => {
    let off = false;
    void scoutSender().then((r) => {
      if (!off && r) setSender(r);
    });
    return () => {
      off = true;
    };
  }, []);
  const draftFor = (c: ScoutCreator): string => {
    if (!sender?.phone || !data.pitch) return "";
    const run = c.run_id ? data.searches.find((x) => x.runIds.includes(c.run_id as string)) : undefined;
    return scoutMessage({ creator: c, sender, pitch: data.pitch, who: whoFrom((run ?? data.searches[0])?.brief ?? "") });
  };

  const saveDm = async (id: string, dm: string) => {
    setData((d) => ({ ...d, creators: d.creators.map((c) => (c.id === id ? { ...c, dm } : c)) }));
    await updateScoutCreator({ companyId, id, dm });
  };

  const started = (d: ScoutData) => {
    setData(d);
    setPicked(d.searches[0]?.id ?? null);
    setSearching(false);
    setTab("match");
    setPage(0);
  };

  const pick = (id: string) => {
    setPicked(id);
    setTab("match");
    setPage(0);
    setQuery("");
  };

  const head = <PageHead title="Scout" />;
  const [intro, setIntro] = useState(true);

  /* Never searched: first what Scout is, then the search is the page. */
  if (!data.run && data.creators.length === 0) {
    if (intro) {
      return (
        <div>
          {head}
          <ScoutIntro accent={accent} onStart={() => setIntro(false)} />
        </div>
      );
    }
    return (
      <div>
        {head}
        <div className="mx-auto mt-6 max-w-[620px]">
          <Card pad={28}>
            <h2 className="display m-0 mb-5 text-[26px] font-semibold text-ink">Find creators</h2>
            <SearchForm accent={accent} initialBrief={data.suggestedBrief ?? ""} onStarted={started} companyId={companyId} />
          </Card>
        </div>
      </div>
    );
  }

  /* A search in progress is the whole page: no tabs, filters or pages to
     poke at until there is a finished list to use them on. */
  if (selRunning && selRun && !showRail) {
    return (
      <div className="page-fit scout-fit flex flex-col">
        <h1 className="m-0 mb-4 shrink-0 text-[26px] font-bold tracking-[-0.5px] text-ink lg:mb-5">Scout</h1>
        <div className="min-h-0 flex-1">
          <ScoutSearching run={selRun} accent={accent} found={scoped.filter((c) => c.status === "match").length} />
        </div>
      </div>
    );
  }

  return (
    <div className="page-fit scout-fit flex flex-col">
      {/* One line on a laptop: title, tabs, search, sort, filters, pages,
          new search. A phone gets three rows: title and new search, tabs
          and pages, search with sort and filters. */}
      <div className="mb-4 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-3 lg:mb-5 lg:gap-x-3">
        <h1 className="m-0 text-[26px] font-bold tracking-[-0.5px] text-ink max-lg:order-1 max-lg:flex-1 lg:mr-3">Scout</h1>
        <div className="flex gap-2 max-lg:order-3">
          {TABS.filter((t) => t.key !== "applied" || counts.applied > 0).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setPage(0);
              }}
              className={`shrink-0 cursor-pointer whitespace-nowrap h-[38px] rounded-full border px-3 text-[13px] font-bold transition-colors lg:px-4 ${
                tab === t.key ? "border-ink bg-ink text-white" : "border-line bg-white text-slate-500 hover:text-ink"
              }`}
            >
              {t.label}
              {counts[t.key] ? <span className="ml-1.5 tabular-nums opacity-70">{counts[t.key]}</span> : null}
            </button>
          ))}
        </div>
        <label className="flex h-[38px] min-w-[150px] flex-1 items-center lg:min-w-[110px] gap-2 rounded-pill border border-line bg-white px-3.5 shadow-card focus-within:border-blue-500 max-lg:order-5">
          <Search size={15} className="shrink-0 text-slate-400" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && typed) void findMore();
            }}
            placeholder="Search"
            className="w-0 min-w-0 flex-1 border-none bg-transparent text-[14px] font-semibold text-ink outline-none placeholder:text-slate-400"
          />
        </label>
          {error ? <span className="text-[13px] font-semibold text-danger">{error}</span> : null}
          {outcome && !error ? (
            <span
              title={companyId ? (last?.error ?? undefined) : undefined}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-pill bg-fill-quiet py-1 pl-3.5 pr-1 text-[13px] font-bold text-slate-500"
            >
              {outcome}
              <button
                type="button"
                aria-label="Search again"
                disabled={finding}
                onClick={() => void findMore()}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-ink transition-transform hover:bg-white active:scale-90 disabled:opacity-40"
              >
                <RotateCw size={14} className={finding ? "animate-spin" : ""} />
              </button>
              <button
                type="button"
                aria-label="Close"
                onClick={closeOutcome}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-slate-400 hover:bg-white hover:text-ink"
              >
                <X size={14} />
              </button>
            </span>
          ) : null}
          <span className="max-lg:order-6">
          <SortDropdown
            options={SCOUT_SORTS}
            value={sort}
            prefix=""
            align="left"
            onSelect={(o) => {
              setSort(o);
              setPage(0);
            }}
          />
          </span>
          <button
            type="button"
            onClick={() => setFiltering(true)}
            className={`max-lg:order-7 inline-flex cursor-pointer items-center gap-[7px] whitespace-nowrap rounded-pill border border-line px-3.5 py-2 text-[13px] font-bold shadow-card transition-transform active:scale-95 ${
              nFilters ? "text-white" : "bg-white text-ink"
            }`}
            style={nFilters ? { backgroundColor: accent, borderColor: accent } : undefined}
          >
            <SlidersHorizontal size={13} />
            Filters{nFilters ? ` ${nFilters}` : ""}
          </button>
          {pages > 1 ? (
            <span className="flex items-center gap-1.5 text-[13px] font-bold text-slate-500 max-lg:order-4 max-lg:ml-auto">
              <button
                type="button"
                aria-label="Previous"
                disabled={safePage === 0}
                onClick={() => setPage(safePage - 1)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink disabled:cursor-default disabled:opacity-35"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="tabular-nums">
                {safePage + 1} / {pages}
              </span>
              <button
                type="button"
                aria-label="Next"
                disabled={safePage >= pages - 1}
                onClick={() => setPage(safePage + 1)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-line bg-white text-ink disabled:cursor-default disabled:opacity-35"
              >
                <ChevronRight size={16} />
              </button>
            </span>
          ) : null}
        {!showRail ? (
          <span className="max-lg:order-2">
            <Pill size="sm" icon={asks && data.request ? Check : Plus} disabled={!canOpenNew} onClick={() => setSearching(true)} style={{ backgroundColor: accent, boxShadow: "none" }}>
              <span className="whitespace-nowrap">{newLabel}</span>
            </Pill>
          </span>
        ) : null}
      </div>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      {showRail ? (
      <SearchRail
        searches={data.searches}
        selected={selSearch?.id ?? null}
        onSelect={pick}
        onNew={() => setSearching(true)}
        newLabel={newLabel}
        canSearch={canOpenNew}
        matches={matchCounts}
        accent={accent}
      />
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div ref={setBoardNode} className="min-h-0 flex-1">
        {selRunning && selRun ? (
          <ScoutSearching run={selRun} accent={accent} found={scoped.filter((c) => c.status === "match").length} />
        ) : shown.length ? (
          <div
            className={`grid h-full content-start gap-3 ${cols ? "" : "grid-cols-2 lg:grid-cols-4"}`}
            style={{
              ...(cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : null),
              ...(rows ? { gridTemplateRows: `repeat(${rows}, minmax(0, ${rowMax ?? 9999}px))` } : null),
            }}
          >
            {shown.map((c) => (
              <div
                key={c.id}
                className={`h-full min-h-0 ${arrived ? "animate-om-fade" : ""}`}
                style={arrived ? { animationDuration: "700ms" } : undefined}
              >
              <CreatorCard
                c={c}
                accent={accent}
                lit={SORT_STAT[sort]}
                onOpen={() => setOpen(c.id)}
              />
              </div>
            ))}
          </div>
        ) : (
          <Card pad={0} className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3">
            <span className="text-[14px] font-semibold text-slate-400">
              {nFilters || typed ? "No one matches." : running ? "Nothing here yet." : "Nothing here."}
            </span>
            {nFilters || typed ? (
              <span className="flex items-center gap-2">
                {!canSearch ? null : (
                  <Pill size="sm" icon={Search} loading={finding} onClick={() => void findMore()} style={{ backgroundColor: accent, boxShadow: "none" }}>
                    Find more
                  </Pill>
                )}
                <Pill
                  size="sm"
                  variant="quiet"
                  onClick={() => {
                    setFilters(NO_FILTERS);
                    setQuery("");
                  }}
                >
                  Clear
                </Pill>
              </span>
            ) : null}
          </Card>
        )}
      </div>
      </div>
      </div>

      {openCreator ? (
        <CreatorModal
          key={`${openCreator.id}-${sender?.phone ?? ""}-${sender?.title ?? ""}`}
          c={openCreator}
          accent={accent}
          draft={draftFor(openCreator)}
          sender={sender}
          onSender={setSender}
          onClose={() => setOpen(null)}
          onSaveDm={(dm) => void saveDm(openCreator.id, dm)}
          onMove={(s) => void move(openCreator.id, s)}
        />
      ) : null}

      {filtering ? (
        <FilterPanel
          filters={filters}
          onChange={(f) => {
            setFilters(f);
            setPage(0);
          }}
          count={list.length}
          accent={accent}
          onClose={() => setFiltering(false)}
          onFindMore={!canSearch ? undefined : () => void findMore()}
          finding={finding}
        />
      ) : null}

      {searching ? (
        asks ? (
          <Modal title="Request new search" onClose={() => setSearching(false)} width={520}>
            <RequestForm
              accent={accent}
              onSent={(d) => {
                setData(d);
                setSearching(false);
              }}
            />
          </Modal>
        ) : (
          <Modal title="New search" onClose={() => setSearching(false)} width={560}>
            <SearchForm accent={accent} initialBrief={ops ? (data.request?.brief ?? "") : (data.suggestedBrief ?? "")} onStarted={started} companyId={companyId} compactLayout />
          </Modal>
        )
      ) : null}
    </div>
  );
}
