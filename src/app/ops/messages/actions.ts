"use server";

/* Noni's side of a creator's thread with Jake (/ops/messages). The reply is
   written as Noni; a trigger pushes it to the creator's phone. */

import { revalidatePath } from "next/cache";

import { getSessionProfile, isPlatformAdmin } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";

export type NoniReplyResult = { ok: true } | { ok: false; error: string };

async function platformAdmin(): Promise<string | null> {
  const { userId, profile } = await getSessionProfile();
  return userId && isPlatformAdmin(profile) ? userId : null;
}

export async function sendNoniReply(creatorId: string, body: string): Promise<NoniReplyResult> {
  const me = await platformAdmin();
  if (!me) return { ok: false, error: "Platform ops only" };
  const text = body.trim();
  if (!text) return { ok: false, error: "Write a message" };
  const db = createServiceClient();
  const { error } = await db.from("noni_messages").insert({ creator_id: creatorId, from_noni: true, author_id: me, body: text.slice(0, 4000) });
  if (error) return { ok: false, error: "That did not send" };
  await db.from("noni_message_reads").upsert({ creator_id: creatorId, noni_read_at: new Date().toISOString() }, { onConflict: "creator_id" });
  revalidatePath("/ops/messages");
  return { ok: true };
}

export async function markNoniThreadRead(creatorId: string): Promise<void> {
  if (!(await platformAdmin())) return;
  await createServiceClient()
    .from("noni_message_reads")
    .upsert({ creator_id: creatorId, noni_read_at: new Date().toISOString() }, { onConflict: "creator_id" });
}
