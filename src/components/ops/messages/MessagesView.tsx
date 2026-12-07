"use client";

import { ArrowUp, MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { markNoniThreadRead, sendNoniReply } from "@/app/ops/messages/actions";
import { Avatar, Card, ListEmpty, ListPage, PageHead } from "@/components/kit";

/* Creators' threads with Noni. Left: every thread, the ones waiting on an
   answer first. Right: the open thread and the box to answer as Jake. */

export type NoniThread = {
  creatorId: string;
  name: string;
  messages: { id: string; fromNoni: boolean; body: string; at: string }[];
  lastAt: string;
  unread: number;
  waiting: boolean;
};

function when(iso: string): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function MessagesView({ threads, initial }: { threads: NoniThread[]; initial: string | null }) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(
    (initial && threads.some((t) => t.creatorId === initial) ? initial : threads[0]?.creatorId) ?? null,
  );
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const open = threads.find((t) => t.creatorId === openId) ?? null;
  const count = open?.messages.length ?? 0;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [openId, count]);

  /* Opening a thread marks it read; new messages show without a reload. */
  useEffect(() => {
    if (openId) void markNoniThreadRead(openId);
  }, [openId, count]);

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 20_000);
    return () => clearInterval(timer);
  }, [router]);

  const send = () => {
    const body = draft.trim();
    if (!body || !open || sending) return;
    setError(null);
    start(async () => {
      const res = await sendNoniReply(open.creatorId, body);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDraft("");
      router.refresh();
    });
  };

  return (
    <ListPage>
      <PageHead title="Messages" />
      {threads.length === 0 ? (
        <Card pad={0}>
          <ListEmpty icon={MessageCircle}>No messages yet</ListEmpty>
        </Card>
      ) : (
        <div className="flex min-h-0 flex-1 gap-4">
          <Card pad={0} className={`min-h-0 w-full shrink-0 flex-col overflow-hidden md:flex md:w-[300px] ${open ? "hidden" : "flex"}`}>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {threads.map((t) => {
                const last = t.messages[t.messages.length - 1];
                const unread = t.unread > 0 && t.creatorId !== openId;
                const active = t.creatorId === openId;
                return (
                  <button
                    key={t.creatorId}
                    type="button"
                    onClick={() => setOpenId(t.creatorId)}
                    className={`flex w-full cursor-pointer items-center gap-3 border-0 border-b border-solid border-line px-4 py-3 text-left transition-colors duration-[160ms] ease-om ${active ? "bg-blue-50" : "bg-white hover:bg-ground"}`}
                  >
                    <Avatar name={t.name} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className={`min-w-0 flex-1 truncate text-[14.5px] text-ink ${unread ? "font-extrabold" : "font-bold"}`}>{t.name}</span>
                        <span className="shrink-0 text-[12px] font-semibold text-slate-400">{when(t.lastAt)}</span>
                      </span>
                      <span className={`mt-0.5 block truncate text-[13px] ${unread ? "font-bold text-ink" : "font-semibold text-slate-400"}`}>
                        {last.fromNoni ? `Jake: ${last.body}` : last.body}
                      </span>
                    </span>
                    {unread ? <span className="h-2.5 w-2.5 shrink-0 bg-blue-600 rounded-pill" /> : null}
                  </button>
                );
              })}
            </div>
          </Card>
          {open ? (
            <Card pad={0} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <div className="flex shrink-0 items-center gap-3 border-b border-line px-5 py-3">
                <button type="button" onClick={() => setOpenId(null)} className="cursor-pointer border-none bg-transparent p-0 text-[13.5px] font-bold text-blue-700 md:hidden">
                  Back
                </button>
                <Avatar name={open.name} size={34} />
                <span className="min-w-0 truncate text-[15px] font-bold text-ink">{open.name}</span>
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-5 py-4">
                {open.messages.map((m) => (
                  <div key={m.id} className={`flex ${m.fromNoni ? "justify-end" : "justify-start"}`}>
                    <div
                      title={when(m.at)}
                      className={`max-w-[78%] whitespace-pre-wrap break-words px-4 py-2.5 text-[14.5px] font-semibold leading-[1.4] rounded-[18px] ${m.fromNoni ? "bg-blue-600 text-white" : "bg-ground text-ink"}`}
                    >
                      {m.body}
                    </div>
                  </div>
                ))}
                <div ref={end} />
              </div>
              <div className="shrink-0 border-t border-line px-4 py-3">
                <div className="flex items-end gap-2">
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    rows={Math.min(4, Math.max(1, draft.split("\n").length))}
                    placeholder="Answer as Jake"
                    className="min-h-[44px] flex-1 resize-none border border-line bg-white px-4 py-[11px] text-[14.5px] font-semibold leading-[1.4] text-ink outline-none rounded-[22px] placeholder:text-slate-400 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={send}
                    disabled={!draft.trim() || sending}
                    aria-label="Send"
                    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border-none bg-blue-600 text-white transition-opacity duration-[160ms] ease-om rounded-pill disabled:cursor-default disabled:opacity-40"
                  >
                    <ArrowUp size={20} />
                  </button>
                </div>
                {error ? <p className="mb-0 mt-2 text-[13px] font-bold text-red-600">{error}</p> : null}
              </div>
            </Card>
          ) : null}
        </div>
      )}
    </ListPage>
  );
}
