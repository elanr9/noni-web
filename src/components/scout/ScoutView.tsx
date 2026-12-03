"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Link2,
  Mail,
  MessageCircle,
  Play,
  Plus,
  RotateCw,
  Search,
  Send,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { refreshScout, requestScout, startScout, updateScoutCreator, writeScoutMessage } from "@/app/admin/scout/actions";
import { Burst } from "@/components/admin/brain/BrainConfirm";
import { Card, Chip, Modal, PageHead, Pill, SortDropdown } from "@/components/kit";
import {
  ACTIVE_RUN,
  NO_FILTERS,
  SCOUT_SORTS,
  SIZE_BANDS,
  compact,
  filterCount,
  joinUrl,
  matchesText,
  searchText,
  lastPosted,
  passes,
  perWeek,
  profileUrl,
  rankOf,
  sortScout,
  type ScoutCreator,
  type ScoutData,
  type ScoutFilters,
  type ScoutRun,
  type ScoutSearch,
  searchFromFilters,
  type ScoutPlatform,
  type ScoutSort,
  type ScoutStatus,
} from "@/lib/scout";

/* Scout: creators Noni found for this company. One screen, no scroll:
   a run's progress on top, then the board paged eight at a time, sorted
   and filtered by what a company picks on: size, how often they post,
   engagement, who they are.
   Message copies Noni's drafted DM (with the creator's own join link) and
   opens their profile, so the company sends it from its own account. */

const TABS = [
  { key: "match", label: "Matches", has: ["match"] },
  { key: "contacted", label: "Contacted", has: ["contacted", "replied"] },
  { key: "applied", label: "Applied", has: ["applied"] },
  { key: "joined", label: "Joined", has: ["joined"] },
  { key: "skipped", label: "Skipped", has: ["skipped", "passed"] },
] as const satisfies ReadonlyArray<{ key: string; label: string; has: readonly ScoutStatus[] }>;
type TabKey = (typeof TABS)[number]["key"];

/* The board never scrolls and never clips: it measures the room it has and
   shows as many columns and full rows of cards as fit, whatever the window
   or the sidebar is doing. A phone gets one column and scrolls. */
const CARD_W = 236;
const GAP = 12;
/* What a card needs under its videos (handle, numbers, three lines, button). */
const CARD_TEXT = 184;
const VIDEO_SHAPE = 9 / 16;

/* coverRows: a tall card shows six videos in two rows instead of stretching
   three into slivers. coverMax caps a lone row's height at a video's shape. */
type Board = { cols: number | null; rows: number | null; perPage: number; coverRows: 1 | 2; coverMax: number | null };

function useBoard(node: HTMLDivElement | null): Board {
  const [board, setBoard] = useState<Board>({ cols: null, rows: null, perPage: 8, coverRows: 1, coverMax: null });
  useEffect(() => {
    if (!node) return;
    const measure = () => {
      const cols = Math.max(1, Math.min(6, Math.floor((node.clientWidth + GAP) / (CARD_W + GAP))));
      let rows: number | null = null;
      let coverRows: 1 | 2 = 1;
      let coverMax: number | null = null;
      if (window.innerWidth >= 1024) {
        /* Every way to fill the room (1 to 4 rows of cards, one or two rows
           of videos in a card): keep the one whose videos are closest to a
           video's own shape, more cards winning a near tie. */
        const coverW = ((node.clientWidth - (cols - 1) * GAP) / cols - 12 - 8) / 3;
        let best = Infinity;
        for (let r = 1; r <= 4; r++) {
          const room = (node.clientHeight - (r - 1) * GAP) / r - CARD_TEXT;
          if (r > 1 && room < 80) break;
          for (const n of [1, 2] as const) {
            const h = (room - (n - 1) * 4) / n;
            const off = h > 0 ? Math.abs(Math.log(coverW / h / VIDEO_SHAPE)) - r * 0.05 : 99;
            if (off < best) {
              best = off;
              rows = r;
              coverRows = n;
            }
          }
        }
        coverMax = Math.round(coverW / 0.46);
      }
      const perPage = rows === null ? (cols > 2 ? cols * 3 : 8) : cols * rows;
      setBoard((b) =>
        b.cols === cols && b.rows === rows && b.perPage === perPage && b.coverRows === coverRows && b.coverMax === coverMax
          ? b
          : { cols, rows, perPage, coverRows, coverMax },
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

function PlatformMark({ platform, size = 13 }: { platform: ScoutPlatform; size?: number }) {
  return platform === "tiktok" ? (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="TikTok" className="shrink-0 fill-ink">
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.77.12V9.77a5.7 5.7 0 0 0-.77-.05 5.68 5.68 0 1 0 5.68 5.68V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3a4.3 4.3 0 0 1-3.24-1.48Z" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Instagram" className="shrink-0 fill-none stroke-ink" strokeWidth={2.2}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" className="fill-ink" />
    </svg>
  );
}

function Face({ c, size }: { c: ScoutCreator; size: number }) {
  const [broken, setBroken] = useState(false);
  const letter = (c.name || c.handle).replace(/[^a-z0-9]/i, "").slice(0, 1).toUpperCase() || "?";
  return c.avatar_url && !broken ? (
    <Image
      src={c.avatar_url}
      alt=""
      width={size}
      height={size}
      onError={() => setBroken(true)}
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

function Cover({ url, cover, views, className = "" }: { url: string; cover: string | null; views: number | null; className?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`group/cover relative block overflow-hidden rounded-[10px] bg-fill-quiet ${className}`}
    >
      {cover && !broken ? (
        <Image
          src={cover}
          alt=""
          fill
          sizes="(min-width: 1024px) 110px, 30vw"
          onError={() => setBroken(true)}
          className="object-cover transition-transform duration-300 group-hover/cover:scale-105"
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

const KIND_LABEL = { ugc: "UGC", creator: "Creator", niche: "In the niche" } as const;
const GENDER_LABEL = { female: "Women", male: "Men" } as const;
const AGE_LABEL = { "18-24": "18 to 24", "25-34": "25 to 34", "35+": "35 and up" } as const;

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

function messageFor(c: ScoutCreator, link: string): string {
  return (c.dm ?? "").replace(/\{link\}/g, link).trim();
}

/* ------------------------------------------------------------------ card */

function CreatorCard({
  c,
  accent,
  link,
  lit,
  coverRows,
  coverMax,
  onOpen,
  onMove,
}: {
  c: ScoutCreator;
  accent: string;
  link: string;
  lit: "followers" | "posts" | "engagement" | null;
  coverRows: 1 | 2;
  coverMax: number | null;
  onOpen: () => void;
  onMove: (status: ScoutStatus) => void;
}) {
  const [burst, setBurst] = useState(false);
  /* Two rows only when there are videos for the second one. */
  const two = coverRows === 2 && c.videos.length > 3;
  const covers = c.videos.slice(0, two ? 6 : 3);
  const rank = rankOf(c);
  const why = c.why ?? (c.source === "link" ? "Applied with your join link" : "");

  const message = () => {
    const text = messageFor(c, link);
    // No message yet: it is written when they are opened.
    if (!text) {
      onOpen();
      return;
    }
    if (text) void navigator.clipboard?.writeText(text).catch(() => undefined);
    window.open(profileUrl(c.platform, c.handle), "_blank", "noopener");
    // Opening their profile is not sending: they only move once marked sent.
    setBurst(true);
  };

  return (
    <Card pad={0} lift onClick={onOpen} className="relative flex h-full min-h-0 cursor-pointer flex-col overflow-hidden">
      <div
        className={`relative grid h-[170px] min-h-0 grid-cols-3 grid-rows-1 gap-1 p-1.5 pb-0 lg:h-auto lg:flex-1 lg:content-center ${two ? "lg:grid-rows-2" : ""}`}
        style={!two && coverMax ? { gridTemplateRows: `minmax(0, ${coverMax}px)` } : undefined}
      >
        {covers.length ? (
          covers.map((v) => <Cover key={v.url} url={v.url} cover={v.cover} views={v.views} className="h-full" />)
        ) : (
          <span className="col-span-3 flex items-center justify-center rounded-[10px] bg-fill-quiet">
            <Face c={c} size={56} />
          </span>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-1.5 px-3.5 pb-3 pt-2.5">
        {/* The whole handle, always: a long one is set smaller. */}
        <span
          className={`flex items-center gap-1.5 font-bold leading-[20px] text-ink ${
            c.handle.length > 22 ? "text-[11.5px]" : c.handle.length > 19 ? "text-[12.5px]" : "text-[14px]"
          }`}
        >
          <PlatformMark platform={c.platform} />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">@{c.handle}</span>
          {rank !== null ? <span className={`shrink-0 text-[13px] tabular-nums ${SCORE_INK[scoreTone(rank)]}`}>{rank}</span> : null}
        </span>

        {c.source !== "link" ? <StatLine c={c} lit={lit} accent={accent} /> : null}

        {/* Three whole lines, no cut off words. */}
        <p className={`m-0 mb-1 h-[51px] overflow-hidden font-medium leading-[17px] text-slate-600 ${why.length > 92 ? "text-[11.5px]" : "text-[12.5px]"}`}>{why}</p>

        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {c.status === "match" ? (
            <>
              <span className="relative flex-1">
                <Pill
                  size="sm"
                  icon={burst ? Check : MessageCircle}
                  onClick={burst ? () => onMove("contacted") : message}
                  className="w-full"
                  style={{ backgroundColor: accent, boxShadow: "none" }}
                >
                  {burst ? "Mark sent" : "Message"}
                </Pill>
                {burst ? <Burst colors={[accent, "#FFC53D", "#2FD27A"]} count={10} reach={38} /> : null}
              </span>
              {c.email && c.email_body ? (
                <a
                  href={`mailto:${c.email}?subject=${encodeURIComponent(c.email_subject ?? "")}&body=${encodeURIComponent((c.email_body ?? "").replace(/\{link\}/g, link))}`}
                  onClick={() => setBurst(true)}
                  aria-label="Email"
                  className="flex h-[33px] w-[33px] items-center justify-center rounded-full bg-fill-quiet text-ink transition-transform active:scale-95"
                >
                  <Mail size={15} />
                </a>
              ) : null}
              <button
                type="button"
                aria-label="Skip"
                onClick={() => onMove("skipped")}
                className="flex h-[33px] w-[33px] cursor-pointer items-center justify-center rounded-full border-none bg-fill-quiet text-slate-500 transition-transform hover:text-ink active:scale-95"
              >
                <X size={15} />
              </button>
            </>
          ) : null}

          {c.status === "contacted" || c.status === "replied" ? (
            <>
              <span className="flex-1 text-[12px] font-bold text-slate-400">
                {c.status === "replied" ? "Replied" : `Sent ${ago(c.contacted_at)}`}
              </span>
              {c.status === "contacted" ? (
                <Pill size="sm" variant="tint" icon={Check} onClick={() => onMove("replied")}>
                  Mark replied
                </Pill>
              ) : null}
              <button
                type="button"
                aria-label="Not interested"
                onClick={() => onMove("passed")}
                className="flex h-[33px] w-[33px] cursor-pointer items-center justify-center rounded-full border-none bg-fill-quiet text-slate-500 hover:text-ink"
              >
                <X size={15} />
              </button>
            </>
          ) : null}

          {c.status === "applied" ? (
            <>
              <Pill size="sm" icon={Check} onClick={() => onMove("joined")} className="flex-1" style={{ backgroundColor: accent, boxShadow: "none" }}>
                Accept
              </Pill>
              <button
                type="button"
                aria-label="Pass"
                onClick={() => onMove("passed")}
                className="flex h-[33px] w-[33px] cursor-pointer items-center justify-center rounded-full border-none bg-fill-quiet text-slate-500 hover:text-ink"
              >
                <X size={15} />
              </button>
            </>
          ) : null}

          {c.status === "joined" ? <Chip tone="green">Joined {ago(c.joined_at)}</Chip> : null}

          {c.status === "skipped" || c.status === "passed" ? (
            <Pill size="sm" variant="quiet" icon={Undo2} onClick={() => onMove("match")}>
              Back to matches
            </Pill>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ detail */

function CreatorModal({
  c,
  accent,
  link,
  onClose,
  onSaveDm,
  onMove,
  onWrite,
}: {
  c: ScoutCreator;
  accent: string;
  link: string;
  onClose: () => void;
  onSaveDm: (dm: string) => void;
  onMove: (status: ScoutStatus) => void;
  /** Writes their first message; called once when a match with none is opened. */
  onWrite: () => void;
}) {
  /* The message is written the moment someone is opened. The modal is
     keyed on it, so it shows the text as soon as it lands. */
  const writing = c.dm === null && c.status === "match";
  const asked = useRef(false);
  useEffect(() => {
    if (!writing || asked.current) return;
    asked.current = true;
    onWrite();
  }, [writing, onWrite]);
  /* Shown with their real link; saved back with the {link} placeholder. */
  const shownDm = (c.dm ?? "").replace(/\{link\}/g, link);
  const [dm, setDmText] = useState(shownDm);
  const [copied, setCopied] = useState(false);
  const dirty = dm !== shownDm;
  const stored = (text: string) => text.split(link).join("{link}");
  const rank = rankOf(c);
  const who = [c.kind ? KIND_LABEL[c.kind] : null, c.gender ? GENDER_LABEL[c.gender] : null, c.age ? AGE_LABEL[c.age] : null, c.on_camera ? "On camera" : null].filter(
    (x): x is string => Boolean(x),
  );

  const send = () => {
    if (dirty) onSaveDm(stored(dm));
    void navigator.clipboard?.writeText(dm.trim()).catch(() => undefined);
    window.open(profileUrl(c.platform, c.handle), "_blank", "noopener");
    setCopied(true);
  };

  const covers = c.videos.filter((v) => v.cover).slice(0, 6);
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
  const facts = [...who, ...c.tags];
  const canSend = c.status === "match" || c.status === "contacted" || c.status === "replied";

  return (
    <Modal onClose={() => { if (dirty) onSaveDm(stored(dm)); onClose(); }} width={covers.length ? 900 : 520}>
      <div className={covers.length ? "grid gap-6 md:grid-cols-[350px_minmax(0,1fr)]" : ""}>
        {covers.length ? (
          <div className={`grid grid-cols-3 gap-1.5 ${tall ? "md:min-h-[430px] md:grid-rows-2" : "self-start"}`}>
            {covers.map((v) => (
              <Cover
                key={v.url}
                url={v.url}
                cover={v.cover}
                views={v.views}
                className={tall ? "aspect-[3/4] md:aspect-auto md:h-full" : "aspect-[9/16]"}
              />
            ))}
          </div>
        ) : null}

        <div className="flex min-w-0 flex-col">
          <div className="flex items-center gap-3.5 pr-11">
            <Face c={c} size={56} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2.5">
                <a
                  href={profileUrl(c.platform, c.handle)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-0 items-center gap-1.5 text-[20px] font-bold tracking-[-0.3px] text-ink no-underline hover:underline"
                >
                  <PlatformMark platform={c.platform} size={16} />
                  <span className="min-w-0 [overflow-wrap:anywhere]">@{c.handle}</span>
                </a>
                {rank !== null ? <span className={`text-[16px] font-bold tabular-nums ${SCORE_INK[scoreTone(rank)]}`}>{rank}</span> : null}
              </span>
              {c.name ? <span className="mt-0.5 block text-[13.5px] font-semibold text-slate-400">{c.name}</span> : null}
            </span>
          </div>

          {numbers.length ? (
            <div className="mt-5 flex border-y border-line py-3.5">
              {numbers.map((x) => (
                <span key={x.label} className="flex min-w-0 flex-1 flex-col border-l border-line pl-3.5 first:border-l-0 first:pl-0">
                  <span className="text-[19px] font-bold tabular-nums leading-[1.2] tracking-[-0.3px] text-ink">{x.value}</span>
                  <span className="mt-0.5 text-[11.5px] font-semibold text-slate-400">{x.label}</span>
                </span>
              ))}
            </div>
          ) : null}

          {c.why ? <p className="m-0 mt-4 text-[15px] font-semibold leading-[1.45] text-ink">{c.why}</p> : null}
          {c.bio ? <p className="m-0 mt-2 text-[13px] font-medium leading-[1.45] text-slate-500">{c.bio}</p> : null}
          {facts.length ? <p className="m-0 mt-2 text-[12.5px] font-semibold leading-[1.5] text-slate-400">{facts.join(" · ")}</p> : null}

          {c.dm !== null || c.status === "match" ? (
            <textarea
              aria-label="Message"
              value={dm}
              onChange={(e) => setDmText(e.target.value)}
              rows={5}
              disabled={writing}
              placeholder={writing ? "Writing" : undefined}
              className="mt-4 box-border min-h-[128px] w-full flex-1 resize-none rounded-[18px] border border-transparent bg-fill-quiet px-4 py-3.5 text-[14.5px] font-semibold leading-[1.5] text-ink outline-none transition-colors placeholder:text-slate-400 focus:border-line focus:bg-white"
            />
          ) : null}

          {canSend || (c.email && c.email_body) ? (
            <div className="mt-3 flex items-center gap-2.5">
              {canSend ? (
                <Pill
                  icon={copied ? Check : MessageCircle}
                  loading={writing}
                  disabled={writing}
                  onClick={copied && c.status === "match" ? () => onMove("contacted") : send}
                  className="flex-1"
                  style={{ backgroundColor: accent, boxShadow: "none" }}
                >
                  {copied && c.status === "match" ? "Mark sent" : copied ? "Copied" : "Copy and open profile"}
                </Pill>
              ) : null}
              {c.email && c.email_body ? (
                <a
                  href={`mailto:${c.email}?subject=${encodeURIComponent(c.email_subject ?? "")}&body=${encodeURIComponent(c.email_body.replace(/\{link\}/g, link))}`}
                  onClick={() => setCopied(true)}
                  className="inline-flex items-center gap-[7px] rounded-pill bg-fill-quiet px-[22px] py-3 text-[14.5px] font-bold text-ink no-underline"
                >
                  <Mail size={16} /> Email
                </a>
              ) : null}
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

const SIZES = [
  { key: "any", label: "Any size", min: null, max: null },
  { key: "small", label: "Under 10k", min: 300, max: 10_000 },
  { key: "mid", label: "10k to 100k", min: 10_000, max: 100_000 },
  { key: "big", label: "Over 100k", min: 100_000, max: 5_000_000 },
] as const;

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
  const [platforms, setPlatforms] = useState<ScoutPlatform[]>(["tiktok", "instagram"]);
  const [size, setSize] = useState<(typeof SIZES)[number]["key"]>("any");
  const [seeds, setSeeds] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (p: ScoutPlatform) =>
    setPlatforms((cur) => (cur.includes(p) ? (cur.length > 1 ? cur.filter((x) => x !== p) : cur) : [...cur, p]));

  const go = async () => {
    setBusy(true);
    setError(null);
    const s = SIZES.find((x) => x.key === size)!;
    const r = await startScout({
      companyId,
      brief,
      platforms,
      seeds: seeds.split(/[\s,]+/).filter(Boolean),
      minFollowers: s.min,
      maxFollowers: s.max,
    });
    setBusy(false);
    if (!r.ok) setError(r.error);
    else onStarted(r.data);
  };

  const chip = (on: boolean): string =>
    `inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13.5px] font-bold transition-colors ${
      on ? "border-ink bg-ink text-white" : "border-line bg-white text-slate-500 hover:text-ink"
    }`;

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
      <div className="flex flex-wrap items-center gap-2">
        {(["tiktok", "instagram"] as const).map((p) => (
          <button key={p} type="button" className={chip(platforms.includes(p))} onClick={() => toggle(p)}>
            {p === "tiktok" ? "TikTok" : "Instagram"}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {SIZES.map((s) => (
          <button key={s.key} type="button" className={chip(size === s.key)} onClick={() => setSize(s.key)}>
            {s.label}
          </button>
        ))}
      </div>
      <input
        value={seeds}
        onChange={(e) => setSeeds(e.target.value)}
        placeholder="Accounts you like, @handle"
        className="box-border w-full rounded-ops-sm border border-line bg-white px-3.5 py-2.5 text-[14.5px] font-semibold text-ink outline-none focus:border-blue-500"
      />
      {error ? <p className="m-0 text-[13px] font-semibold text-danger">{error}</p> : null}
      <Pill icon={Search} loading={busy} onClick={go} style={{ backgroundColor: accent, boxShadow: "none" }}>
        Find creators
      </Pill>
    </div>
  );
}

/* ------------------------------------------------------------------ progress */

const STEPS = ["Searching", "Reading profiles", "Watching videos"];

function stepOf(r: ScoutRun): number {
  if (r.status === "planning" || r.status === "searching") return 0;
  if (r.status === "enriching") return 1;
  return 2;
}

function Counter({ value, label }: { value: number; label: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      setShown(Math.round(start + (value - start) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return (
    <span className="flex flex-col">
      <span className="text-[22px] font-bold tabular-nums text-ink">{shown.toLocaleString()}</span>
      <span className="text-[12px] font-semibold text-slate-400">{label}</span>
    </span>
  );
}

function RunStrip({ run: r, accent }: { run: ScoutRun; accent: string }) {
  const step = stepOf(r);
  const terms = [...(r.plan.account_queries ?? []), ...(r.plan.tiktok_queries ?? []), ...(r.plan.tiktok_hashtags ?? []).map((h) => `#${h}`), ...(r.plan.instagram_hashtags ?? []).map((h) => `#${h}`)];
  const unique = [...new Set(terms)];
  return (
    <Card pad={0} className="mb-4 flex shrink-0 flex-col gap-4 px-5 py-3.5 md:flex-row md:items-center md:gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {STEPS.map((s, i) => (
            <span key={s} className="flex items-center gap-2">
              <span
                className={`flex h-[22px] items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-bold transition-colors duration-300 ${
                  i < step ? "bg-green-soft text-green" : i === step ? "text-white" : "bg-fill-quiet text-slate-400"
                }`}
                style={i === step ? { backgroundColor: accent } : undefined}
              >
                {i < step ? <Check size={12} strokeWidth={3} className="animate-om-check" /> : i === step ? <span className="om-spinner !h-[10px] !w-[10px]" /> : null}
                {s}
              </span>
              {i < STEPS.length - 1 ? <span className="h-px w-4 bg-line" /> : null}
            </span>
          ))}
        </div>
        {unique.length ? (
          <div className="flex min-w-0 gap-1.5 overflow-hidden [mask-image:linear-gradient(to_right,black_85%,transparent)]">
            {unique.slice(0, 10).map((t) => (
              <span key={t} className="shrink-0 rounded-full bg-fill-quiet px-2.5 py-[3px] text-[12px] font-semibold text-slate-500">
                {t}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 gap-6">
        <Counter value={r.counts.posts ?? 0} label="Posts read" />
        <Counter value={r.counts.accounts ?? 0} label="Accounts" />
        <Counter value={r.counts.matches ?? 0} label="Matches" />
      </div>
    </Card>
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
  origin,
  initialOpen = null,
}: {
  initial: ScoutData;
  companyId?: string;
  origin: string;
  /** Dev preview only: a creator to open on load. */
  initialOpen?: string | null;
}) {
  const [data, setData] = useState(initial);
  const [tab, setTab] = useState<TabKey>("match");
  const [boardNode, setBoardNode] = useState<HTMLDivElement | null>(null);
  const { perPage: PER_PAGE, rows, cols, coverRows, coverMax } = useBoard(boardNode);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [searching, setSearching] = useState(false);
  const [sort, setSort] = useState<ScoutSort>("Best");
  const [filters, setFilters] = useState<ScoutFilters>(NO_FILTERS);
  const [filtering, setFiltering] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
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

  /* Contacted and Joined read newest first until a sort is picked. */
  const list = useMemo(() => {
    const t = TABS.find((x) => x.key === tab)!;
    const rows = kept.filter((c) => (t.has as readonly ScoutStatus[]).includes(c.status));
    if (sort === "Best" && (tab === "contacted" || tab === "joined")) {
      return rows.sort((a, b) => Date.parse(b.contacted_at ?? b.created_at) - Date.parse(a.contacted_at ?? a.created_at));
    }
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

  const write = useCallback(
    async (id: string) => {
      const r = await writeScoutMessage({ companyId, id });
      if (!r.ok) {
        // Never left spinning: an empty message they can type themselves.
        setData((d) => ({ ...d, creators: d.creators.map((c) => (c.id === id && c.dm === null ? { ...c, dm: "" } : c)) }));
        setError(r.error);
        return;
      }
      setData((d) => ({
        ...d,
        creators: d.creators.map((c) => (c.id === id ? { ...c, dm: r.dm ?? "", email_subject: r.email_subject, email_body: r.email_body } : c)),
      }));
    },
    [companyId],
  );

  const saveDm = async (id: string, dm: string) => {
    setData((d) => ({ ...d, creators: d.creators.map((c) => (c.id === id ? { ...c, dm } : c)) }));
    await updateScoutCreator({ companyId, id, dm });
  };

  const copyJoin = () => {
    void navigator.clipboard?.writeText(joinUrl(origin, data.joinSlug)).catch(() => undefined);
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 1600);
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

  const head = (
    <PageHead
      title="Scout"
      right={
        <div className="flex w-full items-center gap-2 md:w-auto">
          <Pill variant="quiet" size="sm" icon={linkCopied ? Check : Link2} onClick={copyJoin}>
            {linkCopied ? "Copied" : "Join link"}
          </Pill>
          {data.run ? (
            <form
              className="flex min-w-0 flex-1 items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (typed) void findMore();
              }}
            >
              <label className="flex h-[38px] min-w-0 flex-1 items-center md:w-[260px] md:flex-none gap-2 rounded-pill border border-line bg-white px-3.5 shadow-card focus-within:border-blue-500">
                <Search size={15} className="shrink-0 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search"
                  className="min-w-0 flex-1 border-none bg-transparent text-[14px] font-semibold text-ink outline-none placeholder:text-slate-400"
                />
              </label>
              {!showRail ? (
                <>
                  <Pill size="sm" icon={asks && data.request ? Check : Plus} disabled={!canOpenNew} onClick={() => setSearching(true)} style={{ backgroundColor: accent, boxShadow: "none" }}>
                    <span className="whitespace-nowrap max-md:hidden">{newLabel}</span>
                    <span className="md:hidden">{asks ? (data.request ? "Requested" : "Request") : "New"}</span>
                  </Pill>
                </>
              ) : null}
            </form>
          ) : null}
        </div>
      }
    />
  );

  /* Never searched: the search is the page. */
  if (!data.run && data.creators.length === 0) {
    return (
      <div>
        {head}
        <div className="mx-auto mt-6 max-w-[620px]">
          <Card pad={28}>
            <h2 className="display m-0 mb-5 text-[26px] font-semibold text-ink">Find creators</h2>
            <SearchForm accent={accent} initialBrief="" onStarted={started} companyId={companyId} />
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="page-fit flex flex-col">
      {head}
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
      {selRunning && selRun ? <RunStrip run={selRun} accent={accent} /> : null}

      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2">
        <div className="-mx-1 flex w-full min-w-0 gap-2 overflow-x-auto px-1 [scrollbar-width:none] lg:w-auto lg:flex-1">
          {TABS.filter((t) => t.key !== "applied" || counts.applied > 0).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setPage(0);
              }}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-4 py-1.5 text-[13.5px] font-bold transition-colors ${
                tab === t.key ? "border-ink bg-ink text-white" : "border-line bg-white text-slate-500 hover:text-ink"
              }`}
            >
              {t.label}
              {counts[t.key] ? <span className="ml-1.5 tabular-nums opacity-70">{counts[t.key]}</span> : null}
            </button>
          ))}
        </div>
        <div className="flex w-full items-center gap-2 lg:w-auto">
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
          <button
            type="button"
            onClick={() => setFiltering(true)}
            className={`inline-flex cursor-pointer items-center gap-[7px] whitespace-nowrap rounded-pill border border-line px-3.5 py-2 text-[13px] font-bold shadow-card transition-transform active:scale-95 ${
              nFilters ? "text-white" : "bg-white text-ink"
            }`}
            style={nFilters ? { backgroundColor: accent, borderColor: accent } : undefined}
          >
            <SlidersHorizontal size={13} />
            Filters{nFilters ? ` ${nFilters}` : ""}
          </button>
          {pages > 1 ? (
            <span className="ml-auto flex items-center gap-1.5 text-[13px] font-bold text-slate-500 lg:ml-1">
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
        </div>
      </div>

      <div ref={setBoardNode} className="min-h-0 flex-1">
        {shown.length ? (
          <div
            className={`grid gap-3 lg:h-full ${cols ? "" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}`}
            style={{
              ...(cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : null),
              ...(rows ? { gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` } : null),
            }}
          >
            {shown.map((c) => (
              <CreatorCard
                key={c.id}
                c={c}
                accent={accent}
                link={joinUrl(origin, data.joinSlug, c.code)}
                lit={SORT_STAT[sort]}
                coverRows={coverRows}
                coverMax={coverMax}
                onOpen={() => setOpen(c.id)}
                onMove={(s) => void move(c.id, s)}
              />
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
          key={`${openCreator.id}-${openCreator.dm === null ? "writing" : "written"}`}
          c={openCreator}
          onWrite={() => void write(openCreator.id)}
          accent={accent}
          link={joinUrl(origin, data.joinSlug, openCreator.code)}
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
            <SearchForm accent={accent} initialBrief={ops ? (data.request?.brief ?? "") : ""} onStarted={started} companyId={companyId} compactLayout />
          </Modal>
        )
      ) : null}
    </div>
  );
}
