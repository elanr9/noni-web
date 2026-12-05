/* Upload brief, from the browser: the files go to the brief-imports bucket,
   the brief-import edge function reads them and says what the brief holds
   (`read`), the manager corrects that, then the function pitches the posts
   one by one as it finds them (`pitch`, a stream) and writes each one on its
   own request, so every post of a brief is written at the same time. The
   brief decides how many posts there are. Same calls as the app's
   lib/brief-import. */

import { BRIEF_TYPES, uid, type BriefType, type FillResponse, type PlannedPost } from "@/lib/manager/brief-library";
import { createClient } from "@/lib/supabase/client";

export const MAX_SOURCES = 8;
export const MAX_FILE_BYTES = 24 * 1024 * 1024;
/** Posts written at once. Each is its own request. */
export const WRITE_PARALLEL = 10;
/** The first write reads the documents and leaves them cached; the rest start this long after it. */
export const WARM_MS = 2500;
const PLAN_TIMEOUT_MS = 150_000;
const WRITE_TIMEOUT_MS = 150_000;

/** A rule of the brief, kept in its own words. Sent back as it came, changed or not. */
export type BriefRule = {
  id: string;
  kind: "say" | "show" | "never_say" | "never_show" | "tag" | "disclosure" | "cta" | "claim" | "format" | "tone" | "other";
  text: string;
  applies: string;
  need: "all" | "one" | "none" | "judge";
  where: string;
  exact: string[];
  /** Added or reworded on the review page. */
  byManager?: boolean;
};

/** What Noni took from the brief. The manager sees this before any post is made. */
export type Understanding = {
  productName: string;
  product: string;
  audience: string;
  tone: string;
  /** Posts the brief asks for; 0 when it does not say. */
  asked: number;
  rules: BriefRule[];
  facts: { id: string; wording: string; qualifier: string | null }[];
  /** Posts the brief already holds. */
  examples: { name: string; kind: "script" | "template" | "idea" | "reference"; type: BriefType; text: string; link: string }[];
  formats: string[];
  angles: string[];
  hooks: string[];
  limits: { tagsMin: number; tagsMax: number; secondsMin: number; secondsMax: number; slidesMin: number; slidesMax: number };
  /** What the brief never says and the posts need. */
  gaps: { question: string; why: string; answer?: string }[];
  /** What was set aside as how the old team worked. */
  leftOut: string[];
  read: { parts: number; chars: number; cut: boolean };
};

/** How many posts the brief makes, when it says: the number it asks for, else the posts it holds. Null when it is left to the ideas. */
export function postsToMake(u: Understanding): number | null {
  if (u.asked > 0) return Math.min(60, u.asked);
  const held = u.examples.filter((e) => e.kind !== "reference").length;
  return held > 0 ? Math.min(60, held) : null;
}

export type ReadHandlers = {
  /** What could not be read, each with a sentence the manager can act on. */
  onSkipped?: (reasons: string[]) => void;
  /** A long brief is read in parts. */
  onPart?: (done: number, of: number) => void;
  signal?: AbortSignal;
};

export type PitchHandlers = {
  /** A post was found. They arrive in order. */
  onPost?: (post: PlannedPost) => void;
  signal?: AbortSignal;
};

/** The server calls, swappable so the dev preview can run the flow without a session. */
export type UploadApi = {
  /** Reads the brief. Nothing is made yet. */
  read: (companyId: string, files: File[], link: string, handlers: ReadHandlers) => Promise<{ importId: string; understanding: Understanding }>;
  /** Pitches the posts from what the manager confirmed. With `more`, another batch that repeats nothing; it may be empty. */
  pitch: (importId: string, understanding: Understanding | null, more: boolean, handlers: PitchHandlers) => Promise<{ count: number }>;
  write: (importId: string, post: PlannedPost) => Promise<FillResponse>;
  finish: (importId: string) => void;
};

const FAILED = "That brief did not read. Try again.";
const text = (v: unknown): string => (typeof v === "string" ? v : "");

async function auth(): Promise<{ url: string; headers: Record<string, string> }> {
  const supabase = createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Sign in again.");
  return {
    url: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/brief-import`,
    headers: { "Content-Type": "application/json", apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${session.access_token}` },
  };
}

function postOf(data: Record<string, unknown>): PlannedPost | null {
  const index = Number(data.index);
  const title = text(data.title).trim();
  if (!Number.isInteger(index) || index < 0 || !title) return null;
  const type = BRIEF_TYPES.includes(data.type as BriefType) ? (data.type as BriefType) : "Talking Head";
  const origin = data.origin === "new" ? "new" : data.origin === "pattern" ? "pattern" : "document";
  // Every field is sent back when the post is written: the writer is told who is on camera, where, and what the post is about.
  return { index, title, type, origin, angle: text(data.angle), hook: text(data.hook), source: text(data.source), direction: text(data.direction), link: text(data.link), creator: text(data.creator), scene: text(data.scene), hookStyle: text(data.hookStyle), situation: text(data.situation) };
}

const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

/** What the server understood, with every list present. */
export function understandingOf(raw: unknown): Understanding | null {
  if (!raw || typeof raw !== "object") return null;
  const u = raw as Partial<Understanding>;
  const l = (u.limits ?? {}) as Partial<Understanding["limits"]>;
  return {
    productName: text(u.productName),
    product: text(u.product),
    audience: text(u.audience),
    tone: text(u.tone),
    asked: num(u.asked),
    rules: list<BriefRule>(u.rules).filter((r) => r && typeof r.text === "string" && r.text.trim()),
    facts: list<Understanding["facts"][number]>(u.facts),
    examples: list<Understanding["examples"][number]>(u.examples),
    formats: list<string>(u.formats),
    angles: list<string>(u.angles),
    hooks: list<string>(u.hooks),
    limits: { tagsMin: num(l.tagsMin), tagsMax: num(l.tagsMax), secondsMin: num(l.secondsMin), secondsMax: num(l.secondsMax), slidesMin: num(l.slidesMin), slidesMax: num(l.slidesMax) },
    gaps: list<Understanding["gaps"][number]>(u.gaps).filter((g) => g && typeof g.question === "string"),
    leftOut: list<string>(u.leftOut),
    read: { parts: num(u.read?.parts), chars: num(u.read?.chars), cut: !!u.read?.cut },
  };
}

/** One `event:` block of a text/event-stream body, or null when it carries no data. */
export function parseSseBlock(block: string): { event: string; data: Record<string, unknown> } | null {
  let event = "message";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith(":")) continue;
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  }
  if (!data.length) return null;
  try {
    const parsed: unknown = JSON.parse(data.join("\n"));
    return parsed && typeof parsed === "object" ? { event, data: parsed as Record<string, unknown> } : null;
  } catch {
    return null;
  }
}

/** One call that answers as a stream of events. Rejects with the server's sentence when it sends one. */
async function stream(body: Record<string, unknown>, signal: AbortSignal | undefined, onEvent: (event: string, data: Record<string, unknown>) => void): Promise<void> {
  const { url, headers } = await auth();
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), PLAN_TIMEOUT_MS);
  const onAbort = () => stop.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const res = await fetch(url, { method: "POST", headers: { ...headers, Accept: "text/event-stream" }, body: JSON.stringify(body), signal: stop.signal });
    if (!res.ok || !res.body) {
      const json = (await res.json().catch(() => null)) as { error?: unknown } | null;
      throw new Error(typeof json?.error === "string" && res.status < 500 ? json.error : FAILED);
    }
    let failure: string | null = null;
    const read = (block: string) => {
      const e = parseSseBlock(block);
      if (!e) return;
      if (e.event === "error") failure = text(e.data.message) || FAILED;
      else onEvent(e.event, e.data);
    };
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n");
      let cut = buffer.indexOf("\n\n");
      while (cut >= 0) {
        read(buffer.slice(0, cut));
        buffer = buffer.slice(cut + 2);
        cut = buffer.indexOf("\n\n");
      }
    }
    if (buffer.trim()) read(buffer);
    if (failure) throw new Error(failure);
  } catch (e) {
    if (stop.signal.aborted && !signal?.aborted) throw new Error("That took too long. Try again.");
    throw e;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

async function read(companyId: string, files: File[], link: string, handlers: ReadHandlers): Promise<{ importId: string; understanding: Understanding }> {
  const supabase = createClient();
  const uploaded = await Promise.all(
    files.map(async (file) => {
      const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-80) || "file";
      const path = `${companyId}/${uid()}-${safe}`;
      const { error } = await supabase.storage.from("brief-imports").upload(path, file, { contentType: file.type || "application/octet-stream" });
      if (error) throw new Error(`${file.name} did not upload.`);
      return { path, name: file.name, mime: file.type };
    }),
  );
  let importId = "";
  let understanding: Understanding | null = null;
  await stream({ action: "plan", review: true, files: uploaded, links: link ? [link] : [] }, handlers.signal, (event, data) => {
    if (event === "sources") {
      const skipped = Array.isArray(data.skipped) ? (data.skipped as { reason?: unknown }[]) : [];
      handlers.onSkipped?.(skipped.map((s) => text(s?.reason)).filter(Boolean));
    } else if (event === "reading") handlers.onPart?.(Number(data.done) || 0, Number(data.of) || 0);
    else if (event === "understanding" || event === "result") {
      importId = text(data.import_id) || importId;
      understanding = understandingOf(data.understanding) ?? understanding;
    }
  });
  const got = understanding as Understanding | null;
  if (!importId || !got) throw new Error(FAILED);
  return { importId, understanding: got };
}

async function pitch(importId: string, understanding: Understanding | null, more: boolean, handlers: PitchHandlers): Promise<{ count: number }> {
  let count = 0;
  let seen = 0;
  await stream({ action: "pitch", import_id: importId, ...(understanding ? { understanding } : {}), ...(more ? { more: true } : {}) }, handlers.signal, (event, data) => {
    if (event === "post") {
      const post = postOf(data);
      if (!post) return;
      seen += 1;
      handlers.onPost?.(post);
    } else if (event === "result") count = Number(data.count) || 0;
  });
  // A first batch with nothing in it is a brief that did not work; another batch may honestly add nothing.
  if (!more && !Math.max(count, seen)) throw new Error("No posts came back from that brief. Try a different file.");
  return { count: Math.max(count, seen) };
}

async function write(importId: string, post: PlannedPost): Promise<FillResponse> {
  const { url, headers } = await auth();
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify({ action: "write", import_id: importId, post }), signal: AbortSignal.timeout(WRITE_TIMEOUT_MS) });
  const json = (await res.json().catch(() => null)) as FillResponse | null;
  if (!res.ok || !json || json.error || !json.clips?.length) throw new Error(json?.error || "That post came back empty.");
  return json;
}

function finish(importId: string): void {
  void auth()
    .then(({ url, headers }) => fetch(url, { method: "POST", headers, body: JSON.stringify({ action: "done", import_id: importId }), keepalive: true }))
    .catch(() => undefined);
}

export const UPLOAD_API: UploadApi = { read, pitch, write, finish };
