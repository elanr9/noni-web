"use client";

import { ArrowRight, ArrowUp, Check } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { finishCampaignChat, type CampaignChatAnswers } from "@/app/onboarding/campaign/actions";
import { Burst } from "@/components/admin/brain/BrainConfirm";
import { NoniLine } from "@/components/apply/WelcomeChat";
import { useNavigate } from "@/components/motion/NavProgress";
import { BackButton } from "@/components/onboarding/BackButton";
import { TERM_FLOORS, usd } from "@/lib/campaign-terms";
import { themeTextColor } from "@/lib/media-library-shared";

/* The campaign chat. Every number a campaign needs is one question: Noni
   says in a line what the number is and what most companies pick, and the
   admin taps an answer (or types their own). Nothing is filled in before
   they answer, and nothing here assumes they have run UGC before. The last
   tap saves it all and opens the campaign. No model is called: the
   questions are fixed. */

const NONI_BLUE = "#1BA6EE";

type Key = "video" | "slideshow" | "views" | "cap" | "min" | "posts" | "platforms";
type Option = { value: string; label: string };
type Ask = {
  key: Key;
  text: string;
  options: Option[];
  /** The one most companies pick: the filled chip. */
  usual: string;
  /** A typed answer: dollars or a plain count. None for fixed choices. */
  typed?: { unit: "usd" | "count" | "posts"; placeholder: string; min: number; tooLow: string };
  multi?: boolean;
};

const dollars = (...n: number[]): Option[] => n.map((d) => ({ value: String(d * 100), label: `$${d.toLocaleString("en-US")}` }));

function asksFor(first: string, askPlatforms: boolean): Ask[] {
  const hello = first ? `Hi ${first}! ` : "";
  const asks: Ask[] = [
    {
      key: "video",
      text: `${hello}Time to set what creators get paid. For each one I'll say what most companies do.\n\nCreators get paid for every video they post. Most pay $10 a video. What will you pay?`,
      options: dollars(10, 15, 20, 25),
      usual: "1000",
      typed: { unit: "usd", placeholder: "Or type an amount", min: TERM_FLOORS.video_post_cents, tooLow: "A video pays at least $10." },
    },
    {
      key: "slideshow",
      text: "A slideshow is a post made of photos. It is faster to make, so it pays less. Most pay $5.",
      options: dollars(5, 8, 10),
      usual: "500",
      typed: { unit: "usd", placeholder: "Or type an amount", min: TERM_FLOORS.static_post_cents, tooLow: "A slideshow pays at least $5." },
    },
    {
      key: "views",
      text: "Creators also earn from views, so they push for posts that take off. Most pay $1 for every 1,000 views.",
      options: dollars(1, 2, 3),
      usual: "100",
      typed: { unit: "usd", placeholder: "Or type an amount", min: TERM_FLOORS.cents_per_1k_views, tooLow: "Views pay at least $1 per 1,000." },
    },
    {
      key: "cap",
      text: "One viral post should not drain your budget. Most stop view pay at $300 a post.",
      options: dollars(100, 300, 500, 1000),
      usual: "30000",
      typed: { unit: "usd", placeholder: "Or type an amount", min: 100, tooLow: "Type an amount." },
    },
    {
      key: "min",
      text: "A post only gets paid once enough people have watched it. Most ask for 500 views.",
      options: [500, 1000, 2000].map((n) => ({ value: String(n), label: `${n.toLocaleString("en-US")} views` })),
      usual: "500",
      typed: { unit: "count", placeholder: "Or type a number", min: 0, tooLow: "Type a number." },
    },
    {
      key: "posts",
      text: "How often should each creator post? Most ask for 2 to 3 posts a day.",
      options: [
        { value: "1-1", label: "1 a day" },
        { value: "2-2", label: "2 a day" },
        { value: "1-2", label: "1 to 2 a day" },
        { value: "1-3", label: "1 to 3 a day" },
        { value: "2-3", label: "2 to 3 a day" },
      ],
      usual: "2-3",
      typed: { unit: "posts", placeholder: "Or type it, like 3 or 2 to 4", min: 1, tooLow: "Type 1 to 7 posts a day, like 2 or 1 to 3." },
    },
  ];
  if (askPlatforms) {
    asks.push({
      key: "platforms",
      text: "Where do they post? Most pick both.",
      options: [
        { value: "tiktok", label: "TikTok" },
        { value: "instagram", label: "Instagram" },
      ],
      usual: "",
      multi: true,
    });
  }
  return asks;
}

type Turn = { from: "noni" | "me"; text: string };

function toAnswers(got: Partial<Record<Key, string>>, knownPlatforms: string[]): CampaignChatAnswers {
  const [lo, hi] = (got.posts ?? "2-3").split("-").map(Number);
  return {
    video_post_cents: Number(got.video),
    static_post_cents: Number(got.slideshow),
    cents_per_1k_views: Number(got.views),
    view_pay_cap_cents: Number(got.cap),
    min_views: Number(got.min),
    posts_per_day_min: lo,
    posts_per_day_max: hi,
    platforms: got.platforms ? got.platforms.split(",") : knownPlatforms,
  };
}

export function CampaignChat({
  companyId,
  listingId,
  companyName,
  firstName,
  themeColor,
  knownPlatforms,
  preview = false,
}: {
  companyId: string;
  listingId: string;
  companyName: string;
  firstName: string;
  themeColor: string | null;
  /** Picked in Get started; when there are any, the question is skipped. */
  knownPlatforms: string[];
  /** Dev preview: nothing is saved. */
  preview?: boolean;
}) {
  const { go, pending: leaving } = useNavigate();
  const accent = themeColor ?? NONI_BLUE;
  const onAccent = themeTextColor(accent);
  const sparks = [accent, "#22C55E", "#FBBF24", accent];
  const [asks] = useState(() => asksFor(firstName, knownPlatforms.length === 0));

  const [at, setAt] = useState(0);
  const [turns, setTurns] = useState<Turn[]>(() => [{ from: "noni", text: asks[0].text }]);
  const [settled, setSettled] = useState(false);
  const [got, setGot] = useState<Partial<Record<Key, string>>>({});
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const box = useRef<HTMLInputElement>(null);

  const ask = at < asks.length ? asks[at] : null;
  const done = at >= asks.length;
  const lastNoni = turns.map((t) => t.from).lastIndexOf("noni");
  const answers = done ? toAnswers(got, knownPlatforms) : null;

  /* The newest line stays in sight. */
  useEffect(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
  }, [turns.length, settled, done]);

  const answer = (value: string, shown: string) => {
    if (!ask || !settled) return;
    setError(null);
    const next = { ...got, [ask.key]: value };
    setGot(next);
    setDraft("");
    setPicked([]);
    setSettled(false);
    const following = asks[at + 1];
    const a = toAnswers(next, knownPlatforms);
    const low = usd(a.posts_per_day_min * 30 * a.video_post_cents);
    const high = usd(a.posts_per_day_max * 30 * a.video_post_cents);
    const month = high === low ? low : `${low} to ${high}`;
    setTurns((prev) => [
      ...prev,
      { from: "me", text: shown },
      {
        from: "noni",
        text: following
          ? following.text
          : `That's everything. Your campaign is live and creators can apply. One who posts every day earns ${month} a month, plus view pay.`,
      },
    ]);
    setAt((n) => n + 1);
    /* The last answer: the campaign is saved and live, no switch to flip. */
    if (!following) void goLive(a);
  };

  const sendTyped = () => {
    if (!ask?.typed) return;
    if (ask.typed.unit === "posts") {
      /* "2", "1-3" or "1 to 3". */
      const m = /^\s*(\d)\s*(?:(?:-|to)\s*(\d))?\s*$/i.exec(draft);
      const lo = m ? Number(m[1]) : 0;
      const hi = m?.[2] ? Number(m[2]) : lo;
      if (!m || lo < 1 || hi < lo || hi > 7) {
        setError(ask.typed.tooLow);
        return;
      }
      answer(`${lo}-${hi}`, hi > lo ? `${lo} to ${hi} a day` : `${lo} a day`);
      return;
    }
    const n = Number(draft.replace(/[$,\s]/g, ""));
    if (!draft.trim() || !Number.isFinite(n) || n < 0) {
      setError(ask.typed.tooLow);
      return;
    }
    const value = ask.typed.unit === "usd" ? Math.round(n * 100) : Math.round(n);
    if (value < ask.typed.min) {
      setError(ask.typed.tooLow);
      return;
    }
    answer(String(value), ask.typed.unit === "usd" ? usd(value) : `${value.toLocaleString("en-US")} views`);
  };

  /* Saved once the last question is answered. `live` turns true when it
     landed; a save that failed can be tried again from the summary. */
  const [live, setLive] = useState(false);
  const goLive = async (a: CampaignChatAnswers) => {
    setBusy(true);
    setError(null);
    setLive(false);
    const r = preview ? ({ ok: true } as const) : await finishCampaignChat(companyId, listingId, a);
    setBusy(false);
    if (!r.ok) setError(r.error);
    else setLive(true);
  };

  const startOver = () => {
    setGot({});
    setLive(false);
    setAt(0);
    setSettled(false);
    setError(null);
    setTurns([{ from: "noni", text: asks[0].text }]);
  };

  const rows = answers
    ? [
        ["Video", usd(answers.video_post_cents)],
        ["Slideshow", usd(answers.static_post_cents)],
        ["Per 1,000 views", usd(answers.cents_per_1k_views)],
        ["View pay cap", usd(answers.view_pay_cap_cents)],
        ["Views to get paid", answers.min_views.toLocaleString("en-US")],
        [
          "Posts",
          answers.posts_per_day_max > answers.posts_per_day_min
            ? `${answers.posts_per_day_min} to ${answers.posts_per_day_max} a day`
            : `${answers.posts_per_day_min} a day`,
        ],
        ["Platforms", answers.platforms.map((p) => (p === "tiktok" ? "TikTok" : "Instagram")).join(", ")],
      ]
    : [];

  return (
    <div className="flex min-h-screen flex-col bg-[#fbfbfc] font-ops">
      <style>{`@keyframes chat-dot { 0%, 80%, 100% { opacity: .25; transform: translateY(0) } 40% { opacity: 1; transform: translateY(-3px) } }`}</style>
      <header className="sticky top-0 z-10 flex items-center gap-[9px] bg-[#fbfbfc]/85 px-5 py-4 backdrop-blur sm:px-7">
        <BackButton disabled={leaving || busy} onClick={() => go("/admin")} />
        <Image src="/brand/noni-logo.svg" alt="" width={26} height={26} />
        <span className="text-[18px] font-bold tracking-[-0.6px] text-ink">noni</span>
        <span className="flex-1" />
        {!opened ? (
          <span className="flex items-center gap-1.5" aria-label={`${Math.min(at, asks.length)} of ${asks.length} answered`}>
            {asks.map((q, i) =>
              i < at ? (
                <span
                  key={q.key}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full"
                  style={{ backgroundColor: accent, color: onAccent }}
                >
                  <Check size={13} strokeWidth={3.5} />
                </span>
              ) : (
                <span
                  key={q.key}
                  className={`h-6 w-6 rounded-full border-2 bg-white ${i === at ? "" : "border-line"}`}
                  style={i === at ? { borderColor: accent } : undefined}
                />
              ),
            )}
          </span>
        ) : null}
      </header>

      {opened ? (
        <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center justify-center gap-7 px-5 pb-24 text-center">
          <span
            className="relative inline-flex h-24 w-24 items-center justify-center rounded-full animate-om-check"
            style={{ backgroundColor: "#22C55E", color: "#FFFFFF" }}
          >
            <Burst colors={sparks} count={36} reach={190} />
            <Check size={48} strokeWidth={3.5} />
          </span>
          <h1 className="display m-0 text-[40px] font-bold leading-[1.05] tracking-[-1.4px] text-ink animate-om-rise sm:text-[52px] sm:tracking-[-1.8px]">
            {companyName} is live!
          </h1>
          <button
            type="button"
            disabled={leaving}
            onClick={() => go("/admin")}
            className="group inline-flex cursor-pointer items-center gap-2 rounded-full border-none px-9 py-[18px] text-[18px] font-bold transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.96] disabled:opacity-60 animate-om-rise"
            style={{ backgroundColor: accent, color: onAccent, boxShadow: `0 12px 28px color-mix(in srgb, ${accent} 38%, transparent)` }}
          >
            Go to dashboard
            <ArrowRight size={19} className="transition-transform duration-150 group-hover:translate-x-1" />
          </button>
        </main>
      ) : (
        <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-7 px-5 pt-6" style={{ paddingBottom: done ? 64 : 230 }}>
          {turns.map((turn, i) =>
            turn.from === "me" ? (
              <div key={i} className="flex justify-end animate-om-rise">
                <p
                  className="m-0 max-w-[80%] rounded-[22px] px-[18px] py-3 text-[16px] font-bold leading-[1.5]"
                  style={{ backgroundColor: accent, color: onAccent }}
                >
                  {turn.text}
                </p>
              </div>
            ) : (
              <NoniLine key={i} text={turn.text} live={i === lastNoni && !settled} onDone={() => setSettled(true)} />
            ),
          )}

          {done && settled ? (
            <div className="flex flex-col gap-5 pl-[46px] animate-om-rise">
              <div className="rounded-[20px] border border-line bg-white px-5 py-1.5">
                {rows.map(([label, value], i) => (
                  <div key={label} className={`flex items-center justify-between gap-4 py-3 ${i ? "border-t border-line" : ""}`}>
                    <span className="text-[15px] font-semibold text-slate-500">{label}</span>
                    <span className="text-[15.5px] font-bold text-ink">{value}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => (live ? setOpened(true) : answers ? void goLive(answers) : undefined)}
                  className="group inline-flex cursor-pointer items-center gap-2 rounded-full border-none px-8 py-4 text-[17px] font-bold transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:brightness-105 active:scale-[0.96] disabled:opacity-60"
                  style={{ backgroundColor: accent, color: onAccent, boxShadow: `0 10px 24px color-mix(in srgb, ${accent} 32%, transparent)` }}
                >
                  {busy ? "Saving…" : live ? "Done" : "Try again"}
                  {busy ? null : <ArrowRight size={18} className="transition-transform duration-150 group-hover:translate-x-1" />}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={startOver}
                  className="cursor-pointer rounded-full border-none bg-transparent px-4 py-3 text-[15px] font-bold text-slate-500 hover:text-ink disabled:opacity-50"
                >
                  Change answers
                </button>
              </div>
              {error ? <p className="m-0 text-[14px] font-semibold text-danger">{error}</p> : null}
            </div>
          ) : null}
        </main>
      )}

      {ask && !opened ? (
        <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-[#fbfbfc] via-[#fbfbfc] to-transparent pb-5 pt-10">
          <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3 px-5">
            {error ? <p className="m-0 text-[14px] font-semibold text-danger">{error}</p> : null}
            {settled ? (
              <div className="flex flex-wrap gap-2 animate-om-rise">
                {ask.options.map((o) => {
                  const on = ask.multi ? picked.includes(o.value) : o.value === ask.usual;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => {
                        if (ask.multi) setPicked((p) => (p.includes(o.value) ? p.filter((v) => v !== o.value) : [...p, o.value]));
                        else answer(o.value, o.label);
                      }}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-full border-[1.5px] px-5 py-2.5 text-[15px] font-bold transition-[transform,border-color] duration-150 hover:-translate-y-px active:scale-[0.97] ${
                        on ? "" : "border-line bg-white text-ink hover:border-slate-400"
                      }`}
                      style={on ? { backgroundColor: accent, borderColor: accent, color: onAccent } : undefined}
                    >
                      {ask.multi && on ? <Check size={16} strokeWidth={3} /> : null}
                      {o.label}
                    </button>
                  );
                })}
                {ask.multi ? (
                  <button
                    type="button"
                    disabled={picked.length === 0}
                    onClick={() =>
                      answer(
                        ask.options.filter((o) => picked.includes(o.value)).map((o) => o.value).join(","),
                        ask.options.filter((o) => picked.includes(o.value)).map((o) => o.label).join(", "),
                      )
                    }
                    className="inline-flex cursor-pointer items-center rounded-full border-none bg-ink px-5 py-2.5 text-[15px] font-bold text-white transition-opacity duration-150 active:scale-[0.97] disabled:cursor-default disabled:opacity-30"
                  >
                    Continue
                  </button>
                ) : null}
              </div>
            ) : null}
            {ask.typed ? (
              <div
                onClick={() => box.current?.focus()}
                className="flex cursor-text items-center gap-2 rounded-[28px] border-[1.5px] border-slate-300 bg-white py-2.5 pl-5 pr-2.5 shadow-[0_8px_30px_rgba(15,23,42,0.10)] transition-[border-color] duration-150 hover:border-slate-400"
                style={{ borderColor: draft.trim() ? accent : undefined }}
              >
                {ask.typed.unit === "usd" && draft ? <span className="text-[16.5px] font-medium text-slate-400">$</span> : null}
                <input
                  ref={box}
                  value={draft}
                  disabled={!settled}
                  inputMode={ask.typed.unit === "posts" ? "text" : "decimal"}
                  autoComplete="off"
                  onChange={(e) => {
                    setError(null);
                    setDraft(ask.typed?.unit === "posts" ? e.target.value.replace(/[^0-9a-z \-]/gi, "") : e.target.value.replace(/[^0-9.,]/g, ""));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      sendTyped();
                    }
                  }}
                  placeholder={settled ? ask.typed.placeholder : "Noni is writing…"}
                  className="min-h-[28px] flex-1 border-none bg-transparent py-1.5 text-[16.5px] font-medium text-ink outline-none placeholder:text-slate-500"
                />
                <button
                  type="button"
                  aria-label="Send"
                  onClick={sendTyped}
                  disabled={!settled || !draft.trim()}
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-none transition-[opacity,transform] duration-150 active:scale-90 disabled:cursor-default disabled:opacity-25"
                  style={{ backgroundColor: accent, color: onAccent }}
                >
                  <ArrowUp size={19} strokeWidth={2.5} />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
