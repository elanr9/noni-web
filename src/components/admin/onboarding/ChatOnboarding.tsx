"use client";

import { ArrowRight, ArrowUp, Check } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { getBrainIngestStatus } from "@/app/admin/brain/knowledge-actions";
import { finishChatOnboarding } from "@/app/onboarding/actions";
import { Burst } from "@/components/admin/brain/BrainConfirm";
import { SnapshotReview } from "@/components/admin/brain/SnapshotReview";
import { BackButton } from "@/components/onboarding/BackButton";
import { LanguageSearch } from "@/components/profile/LanguageSearch";
import { WelcomeLaunch } from "@/components/admin/onboarding/WelcomeLaunch";
import { RestartOnboardingButton } from "@/components/RestartOnboardingButton";
import type { IngestState } from "@/lib/admin/brain-model";
import { languageLabel, MAX_LANGUAGES } from "@/lib/creator-profile";
import {
  loadChat,
  sendTurn,
  type ChatAnswer,
  type ChatMessage,
  type ChatProgress,
  type ChatSource,
  type SlotSpec,
} from "@/lib/onboarding-chat";

/* Onboarding as a conversation: Noni asks what a UGC agency asks a new
   client, one message at a time, streamed as it is written. Answers are
   chips for choices and the composer for anything written; a draft from the
   site can be confirmed in one tap. The site is read while they talk, shown
   as a quiet activity line in the thread. */

const POLL_MS = 3000;

/** A site as people say it: www.inkbound.ai. */
/** A phone number as it is typed: ten digits at most, written (555) 123-4567. Never ends on punctuation, so backspace always takes a digit. */
function phoneText(raw: string): string {
  const all = raw.replace(/\D/g, "");
  const d = (all.length > 10 && all.startsWith("1") ? all.slice(1) : all).slice(0, 10);
  if (d.length <= 3) return d ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

function wwwHost(url: string): string {
  const host = url.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
  if (!host) return "";
  return host.startsWith("www.") ? host : `www.${host}`;
}

function Avatar() {
  return (
    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12)]">
      <Image src="/brand/noni-logo.svg" alt="" width={18} height={18} />
    </span>
  );
}

function Typing() {
  return (
    <span className="inline-flex h-7 items-center gap-1" aria-label="Noni is typing">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-2 w-2 rounded-full bg-slate-300"
          style={{ animation: `chat-dot 1.1s ${i * 0.15}s infinite ease-in-out` }}
        />
      ))}
    </span>
  );
}

function AssistantMessage({ text, streaming }: { text: string; streaming?: boolean }) {
  return (
    <div className="flex gap-3.5 animate-om-rise">
      <Avatar />
      <div className="min-w-0 flex-1 pt-[3px] text-[17px] font-medium leading-[1.6] tracking-[-0.1px] text-ink">
        {text ? (
          <p className="m-0 whitespace-pre-wrap">
            {text}
            {streaming ? <span className="ml-0.5 inline-block h-[18px] w-[2px] translate-y-[3px] animate-pulse bg-ink" /> : null}
          </p>
        ) : (
          <Typing />
        )}
      </div>
    </div>
  );
}

/* The reply being written. The words arrive from the model in uneven
   bursts; this types them out at a steady, readable pace instead (faster
   when it falls behind, so it never lags far), with a caret while it goes.
   `final` means nothing more is coming: once every word is on screen it
   calls onDone, and only then do the answer buttons appear. */
function LiveMessage({ text, final, onDone }: { text: string; final: boolean; onDone: () => void }) {
  const [shown, setShown] = useState(0);
  const target = useRef(text);
  const finished = useRef(final);
  const done = useRef(onDone);
  useEffect(() => {
    target.current = text;
    finished.current = final;
    done.current = onDone;
  }, [text, final, onDone]);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let at = 0;
    let called = false;
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const total = target.current.length;
      const behind = total - at;
      /* About 55 characters a second, plus a share of any backlog. */
      if (behind > 0) at = Math.min(total, at + (dt / 1000) * (55 + behind * 2.2));
      setShown(Math.floor(at));
      if (finished.current && Math.floor(at) >= total) {
        if (!called) {
          called = true;
          done.current();
        }
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  /* Keep the line being typed in view. */
  useLayoutEffect(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [shown]);

  const visible = text.slice(0, shown);
  return (
    <div className="flex gap-3.5 animate-om-rise">
      <Avatar />
      <div className="min-w-0 flex-1 pt-[3px] text-[17px] font-medium leading-[1.6] tracking-[-0.1px] text-ink">
        {visible ? (
          <p className="m-0 whitespace-pre-wrap">
            {visible}
            <span className="ml-0.5 inline-block h-[18px] w-[2px] translate-y-[3px] animate-pulse bg-ink" />
          </p>
        ) : (
          <Typing />
        )}
      </div>
    </div>
  );
}

function UserMessage({ text }: { text: string }) {
  return (
    <div className="flex justify-end animate-om-rise">
      <p className="m-0 max-w-[80%] whitespace-pre-wrap rounded-[22px] bg-[#eef1f5] px-[18px] py-3 text-[16px] font-medium leading-[1.5] text-ink">
        {text}
      </p>
    </div>
  );
}

/** How old are you: a big number over a slider, 18 to 65+, then Continue. */
function AgePicker({ disabled, onPick }: { disabled: boolean; onPick: (age: number) => void }) {
  const [age, setAge] = useState(23);
  const pct = ((age - 18) / (65 - 18)) * 100;
  return (
    <div className="flex flex-col items-center gap-4 rounded-[28px] border-[1.5px] border-slate-200 bg-white px-6 pb-5 pt-4 shadow-[0_8px_30px_rgba(15,23,42,0.10)] animate-om-rise">
      <span className="text-[56px] font-extrabold leading-none tracking-[-2px] text-ink tabular-nums">{age >= 65 ? "65+" : age}</span>
      <div className="w-full">
        <input
          type="range"
          min={18}
          max={65}
          value={age}
          disabled={disabled}
          onChange={(e) => setAge(Number(e.target.value))}
          aria-label="Your age"
          className="h-2 w-full cursor-pointer appearance-none rounded-full accent-blue-500"
          style={{ background: `linear-gradient(to right, #3B82F6 ${pct}%, #E2E8F0 ${pct}%)` }}
        />
        <div className="mt-2 flex justify-between text-[13px] font-semibold text-slate-400">
          <span>16</span>
          <span>30</span>
          <span>45</span>
          <span>65+</span>
        </div>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onPick(age)}
        className="w-full cursor-pointer rounded-full border-none bg-blue-500 py-3.5 text-[16px] font-bold text-white transition-transform duration-150 active:scale-[0.98] disabled:opacity-50"
      >
        Continue
      </button>
    </div>
  );
}

function Chip({
  label,
  selected,
  onClick,
  disabled,
  wide = false,
  multi = false,
}: {
  label: string;
  selected?: boolean;
  onClick: () => void;
  disabled?: boolean;
  /** A full-width card for a sentence-long choice. */
  wide?: boolean;
  /** Pick-any: shows a check box. */
  multi?: boolean;
}) {
  if (wide) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={`flex w-full cursor-pointer items-center gap-3 rounded-[16px] border-[1.5px] px-4 py-3 text-left text-[15.5px] font-semibold leading-[1.4] text-ink transition-[background,border-color,transform] duration-150 ease-om active:scale-[0.99] ${
          selected ? "border-accent-deep bg-accent-soft" : "border-line bg-white hover:border-accent"
        }`}
      >
        {multi ? (
          <span
            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border-[1.5px] transition-colors duration-150 ${
              selected ? "border-accent-deep bg-accent-deep text-white" : "border-slate-300 bg-white"
            }`}
          >
            {selected ? <Check size={13} strokeWidth={3} /> : null}
          </span>
        ) : null}
        <span className="flex-1">{label}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`cursor-pointer rounded-full border-[1.5px] px-[18px] py-2.5 text-[15px] font-semibold text-ink transition-[background,border-color,transform] duration-150 ease-om active:scale-[0.97] disabled:cursor-default disabled:opacity-50 ${
        selected ? "border-accent-deep bg-accent-soft" : "border-line bg-white hover:border-accent"
      }`}
    >
      {selected ? <Check size={15} strokeWidth={3} className="-ml-0.5 mr-1.5 inline-block -translate-y-px text-accent-deep" /> : null}
      {label}
    </button>
  );
}

export function ChatOnboarding({
  companyId,
  email,
  initialScan,
  planSet = false,
  canRestart = false,
  source,
  done,
  fresh = false,
  firstName = "",
}: {
  /** No conversation yet: the welcome screen shows from the first paint. */
  fresh?: boolean;
  firstName?: string;
  /** Another conversation in the same format (the apply chat). With one,
      there is no company yet: no site scan, and `done` is what the end shows. */
  source?: ChatSource;
  done?: React.ReactNode;
  /** Testing accounts get a restart button in the header. */
  canRestart?: boolean;
  companyId?: string;
  email: string;
  initialScan?: IngestState | null;
  /** A plan is already in place: the chat ends on the dashboard, not the call. */
  planSet?: boolean;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<SlotSpec | null>(null);
  const [streaming, setStreaming] = useState<string | null>(null);
  /* The finished reply, held until it has typed out on screen. */
  const [queued, setQueued] = useState<{ text: string; slot: string; next: SlotSpec | null } | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [scan, setScan] = useState<IngestState | null>(initialScan ?? null);
  const [name, setName] = useState(firstName);
  const [finishing, setFinishing] = useState(false);
  const [lastAnswer, setLastAnswer] = useState<ChatAnswer | null>(null);
  const [progress, setProgress] = useState<ChatProgress | null>(null);
  /* A company's first visit (from the invite email) opens on a welcome
     screen; the chat starts from its button. Back returns to it. */
  const [welcome, setWelcome] = useState(fresh && !source);
  /* The chat is finished: a full screen thank you takes over the thread. */
  const [thanked, setThanked] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const composer = useRef<HTMLDivElement>(null);
  /* The thread always clears the answer area, however tall it gets. */
  const [composerH, setComposerH] = useState(160);

  const scanRuns = scan?.ingest?.status === "running";

  /* Keep the newest words in view while they stream. */
  useLayoutEffect(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [messages, streaming, pending, composerH]);

  useEffect(() => {
    const el = composer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setComposerH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  });

  /* A new question puts the cursor in the box, so it reads as a place to
     type. Phones only for written questions, so the keyboard does not cover
     the buttons. */
  useEffect(() => {
    if (!pending || busy || pending.kind === "summary" || pending.kind === "done") return;
    const fine = window.matchMedia("(pointer: fine)").matches;
    if (fine || pending.kind === "text") box.current?.focus({ preventScroll: true });
  }, [pending, busy]);

  /* The composer grows with what is typed. */
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [draft, pending]);

  useEffect(() => {
    if (!scanRuns) return;
    const id = window.setInterval(() => {
      void getBrainIngestStatus().then((r) => {
        if (r.ok) setScan(r.data);
      });
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [scanRuns]);

  const turn = useCallback(async (answer: ChatAnswer | null) => {
    setError(null);
    setBusy(true);
    setPending(null);
    setStreaming("");
    try {
      let text = "";
      const next = await sendTurn(
        answer,
        (piece) => {
          text += piece;
          setStreaming(text);
        },
        setProgress,
        source,
      );
      /* Shown once it has finished typing out (commit). */
      setQueued({ text: text.trim(), slot: next?.key ?? "end", next });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Noni could not answer. Try again.");
      setLastAnswer(answer);
      setStreaming(null);
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source?.endpoint]);

  /* The reply has typed out: it joins the thread and its answers appear. */
  const queuedRef = useRef(queued);
  useEffect(() => {
    queuedRef.current = queued;
  }, [queued]);
  const commit = useCallback(() => {
    const q = queuedRef.current;
    if (!q) return;
    queuedRef.current = null;
    setMessages((m) => [...m, { role: "assistant", text: q.text, slot: q.slot }]);
    setPending(q.next);
    setQueued(null);
    setPicked([]);
    setDraft("");
    setLastAnswer(null);
    setStreaming(null);
    setBusy(false);
  }, []);

  /* Open: pick the conversation up where it was, or start it. */
  useEffect(() => {
    let live = true;
    void loadChat(source)
      .then((state) => {
        if (!live) return;
        if (state.first_name) setName(state.first_name);
        if (state.progress) setProgress(state.progress);
        if (state.messages.length) {
          setMessages(state.messages);
          setWelcome(false);
          /* Opened from the Get started chat: its first lines are here and
             the last word was theirs, so Noni asks the next question. */
          if (state.messages[state.messages.length - 1].role === "user") void turn(null);
          else {
            setPending(state.pending);
            setBusy(false);
          }
        } else if (!source) {
          setWelcome(true);
          setBusy(false);
        } else void turn(null);
      })
      .catch((e: unknown) => {
        if (!live) return;
        setError(e instanceof Error ? e.message : "The conversation could not be loaded.");
        setBusy(false);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  const answer = (value: string | string[], text: string) => {
    if (!pending || busy) return;
    const a: ChatAnswer = { slot: pending.key, value, text };
    setMessages((m) => [...m, { role: "user", text, slot: pending.key }]);
    void turn(a);
  };

  const send = () => {
    let text = draft.trim();
    if (!pending) return;
    /* Pick any: what they ticked and what they typed go in together. */
    if (pending.kind === "multi") {
      if (!picked.length && !text) return;
      const labels = (pending.options ?? []).filter((o) => picked.includes(o.value)).map((o) => o.label);
      return answer([...picked, ...(text ? [text] : [])], [...labels, ...(text ? [text] : [])].join(", "));
    }
    if (!text) return;
    if (pending.key === "phone" && text.replace(/\D/g, "").length !== 10) return;
    /* The box shows "www." in front; whatever they typed becomes www.domain. */
    if (pending.key === "website") text = wwwHost(text);
    answer(text, text);
  };

  const finish = async () => {
    if (!companyId) return;
    setFinishing(true);
    const r = await finishChatOnboarding(companyId);
    if (!r.ok) {
      setFinishing(false);
      setError(r.error);
      return;
    }
    router.push(r.next);
  };

  const over = !source && pending?.kind === "done" && !busy;
  useEffect(() => {
    if (!over) return;
    /* The closing words land first, then the thank you takes the screen. */
    const id = window.setTimeout(() => setThanked(true), 900);
    return () => window.clearTimeout(id);
  }, [over]);

  const begin = () => {
    setWelcome(false);
    if (messages.length === 0 && streaming === null) void turn(null);
  };

  if (welcome) {
    return (
      <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#fbfbfc] font-ops">
        <WelcomeLaunch />
        <header className="flex items-center gap-[9px] px-5 py-4 sm:px-7">
          <Image src="/brand/noni-logo.svg" alt="" width={26} height={26} />
          <span className="text-[18px] font-bold tracking-[-0.6px] text-ink">noni</span>
          <span className="flex-1" />
          {canRestart ? <RestartOnboardingButton variant="pill" /> : null}
        </header>
        <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center justify-center gap-7 px-5 pb-24 text-center">
          <h1 className="display m-0 text-[52px] font-bold leading-[1.05] tracking-[-1.8px] text-ink animate-om-rise">
            Hey{name ? ` ${name}` : ""}, welcome to <span className="text-blue-500">Noni</span>!
          </h1>
          <p className="m-0 max-w-[560px] text-[19px] font-medium leading-[1.55] text-slate-500 animate-om-rise">
            We&apos;re so excited to work with you. Take 10 minutes to complete our onboarding. Once that&apos;s all
            done, we can get your UGC campaigns started!
          </p>
          <button
            type="button"
            onClick={begin}
            className="group inline-flex cursor-pointer items-center gap-2 rounded-full border-none bg-blue-500 px-9 py-[18px] text-[18px] font-bold text-white shadow-[0_12px_28px_rgba(59,130,246,0.34)] transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.96] animate-om-rise"
          >
            Let&apos;s get started
            <ArrowRight size={19} className="transition-transform duration-150 group-hover:translate-x-1" />
          </button>
        </main>
      </div>
    );
  }

  if (thanked) {
    return (
      <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#fbfbfc] font-ops">
        <header className="flex items-center gap-[9px] px-5 py-4 sm:px-7">
          <Image src="/brand/noni-logo.svg" alt="" width={26} height={26} />
          <span className="text-[18px] font-bold tracking-[-0.6px] text-ink">noni</span>
          <span className="flex-1" />
          {canRestart ? <RestartOnboardingButton variant="pill" /> : null}
        </header>
        <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center justify-center gap-7 px-5 pb-24 text-center">
          <span
            className="relative inline-flex h-24 w-24 items-center justify-center rounded-full animate-om-check"
            style={{ backgroundColor: "#22C55E", color: "#FFFFFF" }}
          >
            <Burst colors={["#3B82F6", "#22C55E", "#FBBF24", "#3B82F6"]} count={36} reach={190} />
            <Check size={48} strokeWidth={3.5} />
          </span>
          <h1 className="display m-0 text-[52px] font-bold leading-[1.05] tracking-[-1.8px] text-ink animate-om-rise">
            Thanks{name ? ` ${name}` : ""}, we got
            <br />
            everything we need!
          </h1>
          <button
            type="button"
            onClick={() => void finish()}
            disabled={finishing}
            className="group inline-flex cursor-pointer items-center gap-2 rounded-full border-none bg-blue-500 px-9 py-[18px] text-[18px] font-bold text-white shadow-[0_12px_28px_rgba(59,130,246,0.34)] transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:brightness-105 active:translate-y-0 active:scale-[0.96] disabled:opacity-60 animate-om-rise"
          >
            {finishing ? "One sec…" : planSet ? "Go to dashboard" : "Book your call"}
            {finishing ? null : <ArrowRight size={19} className="transition-transform duration-150 group-hover:translate-x-1" />}
          </button>
          {error ? <p className="m-0 text-[14px] font-semibold text-danger">{error}</p> : null}
        </main>
      </div>
    );
  }

  const choice = pending && (pending.kind === "choice" || pending.kind === "multi") && !busy;
  const languages = pending?.key === "languages";
  const composerOn = pending && pending.kind !== "summary" && pending.kind !== "done";

  return (
    <div className="flex min-h-screen flex-col bg-[#fbfbfc] font-ops">
      <style>{`@keyframes chat-dot { 0%, 80%, 100% { opacity: .25; transform: translateY(0) } 40% { opacity: 1; transform: translateY(-3px) } }`}</style>
      <header className="sticky top-0 z-10 flex items-center gap-[9px] bg-[#fbfbfc]/85 px-5 py-4 backdrop-blur sm:px-7">
        {!source ? <BackButton disabled={busy || finishing} onClick={() => setWelcome(true)} /> : null}
        <Image src="/brand/noni-logo.svg" alt="" width={26} height={26} />
        <span className="text-[18px] font-bold tracking-[-0.6px] text-ink">noni</span>
        <span className="flex-1" />
        {canRestart ? <RestartOnboardingButton variant="pill" /> : null}
        {progress && progress.total > 0 ? (
          <span className="flex items-center gap-2.5" aria-label={`${progress.at} of ${progress.total} answered`}>
            <span className="hidden text-[13px] font-semibold text-slate-400 sm:inline">
              {progress.at >= progress.total ? "Done" : `${progress.total - progress.at} to go`}
            </span>
            <span className="h-1.5 w-24 overflow-hidden rounded-full bg-line sm:w-32">
              <span
                className="block h-full rounded-full bg-blue-500 transition-[width] duration-500 ease-om-spring"
                style={{ width: `${Math.round((progress.at / progress.total) * 100)}%` }}
              />
            </span>
          </span>
        ) : null}
      </header>

      <main
        className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-7 px-5 pt-6"
        style={{ paddingBottom: (composerOn ? composerH : 0) + 48 }}
      >
        {messages.map((m, i) => (
          <div key={i} className="flex flex-col gap-3">
            {m.role === "assistant" ? <AssistantMessage text={m.text} /> : <UserMessage text={m.text} />}
          </div>
        ))}
        {streaming !== null ? (
          <LiveMessage text={queued?.text ?? streaming} final={queued !== null} onDone={commit} />
        ) : messages.length === 0 ? (
          /* Loading the conversation: Noni is typing, never a blank page. */
          <div className="flex gap-3.5">
            <Avatar />
            <div className="min-w-0 flex-1 pt-[3px]">
              <Typing />
            </div>
          </div>
        ) : null}

        {pending?.kind === "summary" && !busy ? (
          <div className="pl-[46px] animate-om-rise">
            <SnapshotReview
              compact
              refreshKey={scan?.ingest ? `${scan.ingest.status}:${scan.ingest.phase}:${scan.summary.sources}` : undefined}
              scanning={scanRuns}
              pending={busy}
              onDone={() => answer("done", "Looks right")}
            />
          </div>
        ) : null}

        {pending?.kind === "done" && !busy && done ? (
          <div className="pl-[46px] animate-om-rise">{done}</div>
        ) : null}

        {pending?.kind === "done" && !busy && !done ? (
          <div className="flex flex-col gap-4 pl-[46px] animate-om-rise">
            <button
              type="button"
              onClick={() => void finish()}
              disabled={finishing}
              className="w-full cursor-pointer rounded-full border-none bg-ink px-6 py-4 text-[16px] font-bold text-white transition-transform duration-150 active:scale-[0.98] disabled:opacity-60 sm:w-auto sm:self-start"
            >
              {finishing ? "One sec…" : planSet ? "Go to dashboard" : "Book your call"}
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-center gap-3 pl-[46px] text-[14px] font-semibold text-danger">
            <span>{error}</span>
            {lastAnswer || messages.length === 0 ? (
              <button
                type="button"
                className="cursor-pointer rounded-full border border-line bg-white px-3 py-1.5 text-[13px] font-bold text-ink"
                onClick={() => {
                  if (lastAnswer) setMessages((m) => m.slice(0, -1));
                  void turn(lastAnswer);
                }}
              >
                Try again
              </button>
            ) : null}
          </div>
        ) : null}
      </main>

      {composerOn ? (
        <div ref={composer} className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-[#fbfbfc] via-[#fbfbfc] to-transparent pb-5 pt-10">
          <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3 px-5">
            {choice && pending.options && pending.kind === "multi" && !languages ? (
              <p className="m-0 text-[13px] font-semibold text-slate-400">
                {pending.max ? `Pick up to ${pending.max}` : "Pick any, or add your own"}
              </p>
            ) : null}
            {choice && pending.options && !languages ? (
              <div
                className={`animate-om-rise ${
                  /* Sentences read better as a stack of cards than as pills. */
                  pending.options.some((o) => o.label.length > 28) ? "flex flex-col items-stretch gap-2" : "flex flex-wrap gap-2"
                }`}
              >
                {pending.options.map((o) => (
                  <Chip
                    key={o.value}
                    label={o.label}
                    wide={pending.options!.some((x) => x.label.length > 28)}
                    multi={pending.kind === "multi"}
                    selected={picked.includes(o.value)}
                    onClick={() => {
                      if (pending.kind === "multi") {
                        setPicked((p) =>
                          p.includes(o.value)
                            ? p.filter((x) => x !== o.value)
                            : pending.max && p.length >= pending.max
                              ? p
                              : [...p, o.value],
                        );
                      } else answer(o.value, o.label);
                    }}
                  />
                ))}
              </div>
            ) : null}
            {pending.kind === "text" && pending.draft && !busy ? (
              <div className="flex flex-wrap gap-2 animate-om-rise">
                <button
                  type="button"
                  onClick={() =>
                    pending.key === "website"
                      ? answer(wwwHost(pending.draft!), wwwHost(pending.draft!))
                      : answer(pending.draft!, pending.draft!)
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-none bg-blue-500 px-4 py-2.5 text-[15px] font-bold text-white active:scale-[0.97]"
                >
                  <Check size={16} strokeWidth={3} />
                  {pending.key === "website"
                    ? `Yes, ${wwwHost(pending.draft)}`
                    : pending.key === "company_name" || pending.key === "your_name"
                      ? `Yes, ${pending.draft}`
                      : "That's right"}
                </button>
                {pending.key !== "website" ? (
                  <Chip
                    label="Let me edit it"
                    onClick={() => {
                      setDraft(pending.draft!);
                      box.current?.focus();
                    }}
                  />
                ) : null}
              </div>
            ) : null}
            {pending.kind === "age" ? (
              <AgePicker disabled={busy} onPick={(age) => answer(String(age), age >= 65 ? "65+" : String(age))} />
            ) : languages ? (
              /* Languages are found by search, every one of them, in place of the chips and the text box. */
              busy ? null : (
                <div className="flex flex-col gap-3 rounded-[28px] bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.10)] animate-om-rise">
                  <LanguageSearch
                    value={picked}
                    max={pending.max ?? MAX_LANGUAGES}
                    onToggle={(k) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length >= (pending.max ?? MAX_LANGUAGES) ? p : [...p, k]))}
                  />
                  <button
                    type="button"
                    disabled={picked.length === 0}
                    onClick={() => answer(picked, picked.map(languageLabel).join(", "))}
                    className="inline-flex h-12 cursor-pointer items-center justify-center rounded-full border-none bg-accent-deep text-[16px] font-bold text-white transition-opacity duration-150 disabled:cursor-default disabled:opacity-40"
                  >
                    Continue
                  </button>
                </div>
              )
            ) : (
            <div
              onClick={() => box.current?.focus()}
              className="flex cursor-text items-end gap-2 rounded-[28px] border-[1.5px] border-slate-300 bg-white py-2.5 pl-5 pr-2.5 shadow-[0_8px_30px_rgba(15,23,42,0.10)] transition-[border-color,box-shadow] duration-150 hover:border-slate-400 focus-within:border-blue-500 focus-within:shadow-[0_0_0_4px_rgba(59,130,246,0.15),0_8px_30px_rgba(15,23,42,0.10)]"
            >
              {pending.key === "website" ? (
                <span className="-mr-2 select-none self-center py-2 text-[16px] font-medium text-slate-400">www.</span>
              ) : null}
              <textarea
                ref={box}
                /* Keep browser AI writing help, autofill and extensions out of
                   the chat box: they popped grey suggestion boxes over it. */
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="sentences"
                {...{ writingsuggestions: "false" }}
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
                data-1p-ignore="true"
                data-lpignore="true"
                inputMode={pending.key === "phone" ? "numeric" : undefined}
                value={draft}
                disabled={busy}
                onChange={(e) =>
                  setDraft(
                    pending.key === "phone"
                      ? phoneText(e.target.value)
                      : pending.key === "website"
                      ? e.target.value.replace(/^\s*(https?:\/\/)?(www\.)?/i, "")
                      : e.target.value,
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder={
                  busy
                    ? "Noni is writing…"
                    : pending.kind === "text"
                      ? pending.key === "website"
                        ? "yourcompany.com"
                        : pending.placeholder || "Type your answer here"
                      : pending.kind === "multi"
                        ? "Add your own"
                        : pending.placeholder || "Or type it in your own words"
                }
                rows={pending.kind === "text" && pending.key !== "website" && pending.key !== "phone" ? 2 : 1}
                className="max-h-[220px] min-h-[28px] flex-1 resize-none self-center border-none bg-transparent py-1.5 text-[16.5px] font-medium leading-[1.5] text-ink caret-blue-500 outline-none placeholder:text-slate-500"
              />
              {pending.kind === "multi" && picked.length ? (
                <button
                  type="button"
                  onClick={send}
                  disabled={busy}
                  className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border-none bg-accent-deep px-4 text-[15px] font-bold text-white transition-transform duration-150 active:scale-95 disabled:opacity-40 animate-om-rise"
                >
                  Continue
                  <ArrowUp size={17} strokeWidth={2.5} className="rotate-90" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Send"
                  onClick={send}
                  disabled={busy || !draft.trim() || (pending.key === "phone" && draft.replace(/\D/g, "").length !== 10)}
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-ink text-white transition-[opacity,transform] duration-150 active:scale-90 disabled:cursor-default disabled:opacity-25"
                >
                  <ArrowUp size={19} strokeWidth={2.5} />
                </button>
              )}
            </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
