/* Add link, from the browser: a TikTok or Instagram post in, that post rebuilt
   for the company out. reference-analyze watches, listens to and reads the
   post (polled, one to three minutes) and says what kind of brief it is;
   brief-fill then writes the brief on its skeleton. Nobody picks a post type.
   Same calls as the app's lib/reference-brief. */

import { BRIEF_TYPES, type BriefType, type FillResponse } from "@/lib/manager/brief-library";
import { createClient } from "@/lib/supabase/client";

export type ReadPhase = "reading" | "transcribing" | "sampling_frames" | "reading_slides" | "analyzing";

export type ReferenceRead = {
  type: BriefType;
  media: "video" | "slideshow";
  author: string | null;
  seconds: number | null;
  slides: number;
  views: number | null;
};

/** The server calls, swappable so the dev preview can run the flow without a session. */
export type LinkApi = {
  read: (link: string, handlers: { onPhase?: (phase: ReadPhase) => void; signal?: AbortSignal }) => Promise<ReferenceRead>;
  write: (link: string, note: string) => Promise<FillResponse & { type: BriefType }>;
};

const POLL_MS = 3000;
const READ_MAX_MS = 5 * 60_000;
const WRITE_TIMEOUT_MS = 150_000;
const FAILED = "That post did not read. Try again.";
const PHASES: readonly ReadPhase[] = ["reading", "transcribing", "sampling_frames", "reading_slides", "analyzing"];

/** The TikTok or Instagram post address in pasted text, or null. */
export function socialLink(raw: string): string | null {
  const found = raw.trim().match(/https?:\/\/\S+|(?:www\.|vm\.|vt\.)?(?:tiktok\.com|instagram\.com)\/\S+/i)?.[0]?.replace(/[),.]+$/, "");
  if (!found) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(found) ? found : `https://${found}`);
    return /(^|\.)(tiktok|instagram)\.com$/i.test(url.hostname) && url.pathname.length > 1 ? url.href : null;
  } catch {
    return null;
  }
}

async function call(fn: string, body: Record<string, unknown>, timeoutMs: number): Promise<{ status: number; json: Record<string, unknown> | null }> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Sign in again.");
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");

function readOf(json: Record<string, unknown>): ReferenceRead {
  const a = (json.analysis ?? {}) as { media?: string; author?: string | null; duration_ms?: number | null; slides?: unknown[]; metrics?: { views?: number | null } };
  return {
    type: BRIEF_TYPES.includes(json.brief_type as BriefType) ? (json.brief_type as BriefType) : "Talking Head",
    media: a.media === "slideshow" ? "slideshow" : "video",
    author: a.author?.trim() || null,
    seconds: a.duration_ms ? Math.max(1, Math.round(a.duration_ms / 1000)) : null,
    slides: Array.isArray(a.slides) ? a.slides.length : 0,
    views: typeof a.metrics?.views === "number" ? a.metrics.views : null,
  };
}

async function read(link: string, handlers: { onPhase?: (phase: ReadPhase) => void; signal?: AbortSignal }): Promise<ReferenceRead> {
  const until = Date.now() + READ_MAX_MS;
  let first = true;
  let misses = 0;
  while (Date.now() < until) {
    if (handlers.signal?.aborted) throw new Error("stopped");
    const res = await call("reference-analyze", { url: link }, 30_000).catch(() => null);
    const status = text(res?.json?.status);
    if (res && res.status >= 400 && res.status < 500) throw new Error(text(res.json?.error) || FAILED);
    if (!status) {
      misses += 1;
      if (misses >= 4) throw new Error(FAILED);
    } else if (status === "done") {
      return readOf(res!.json!);
    } else if (status === "failed") {
      /* A failure stored by an earlier try is not this one's answer: the post is read again, once. */
      if (!first) throw new Error(text(res!.json!.reason) || FAILED);
      const again = await call("reference-analyze", { url: link, force: true }, 30_000).catch(() => null);
      if (text(again?.json?.status) === "failed") throw new Error(text(again!.json!.reason) || FAILED);
      if (text(again?.json?.status) === "done") return readOf(again!.json!);
      handlers.onPhase?.("reading");
    } else {
      misses = 0;
      const phase = text(res!.json!.phase) as ReadPhase;
      if (PHASES.includes(phase)) handlers.onPhase?.(phase);
    }
    first = false;
    await new Promise((r) => window.setTimeout(r, POLL_MS));
  }
  throw new Error("That took too long. Try again.");
}

async function write(link: string, note: string): Promise<FillResponse & { type: BriefType }> {
  const res = await call("brief-fill", { mode: "guided", type: "auto", link, linkNotes: note.trim() }, WRITE_TIMEOUT_MS);
  const json = res.json as (FillResponse & { type?: string }) | null;
  if (res.status >= 400 || !json || json.error || !json.clips?.length) throw new Error(json?.error || "That post came back empty.");
  return { ...json, type: BRIEF_TYPES.includes(json.type as BriefType) ? (json.type as BriefType) : "Talking Head" };
}

export const LINK_API: LinkApi = { read, write };

/** "1.2M", "48K", "950". */
export function compactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, "")}K`;
  return String(n);
}
