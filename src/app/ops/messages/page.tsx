import { MessagesView, type NoniThread } from "@/components/ops/messages/MessagesView";
import { createServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

type Row = { id: string; creator_id: string; from_noni: boolean; body: string; created_at: string };

/* Every creator's thread with Noni (Jake's welcome and what they asked),
   the ones waiting on an answer first. The ops layout already limits /ops to
   the platform admin; the actions check again. */
export default async function OpsMessagesPage({ searchParams }: { searchParams: Promise<{ creator?: string }> }) {
  const { creator } = await searchParams;
  const db = createServiceClient();
  const { data: rows } = await db
    .from("noni_messages")
    .select("id, creator_id, from_noni, body, created_at")
    .order("created_at", { ascending: true })
    .limit(5000);
  const messages = (rows ?? []) as Row[];
  const ids = [...new Set(messages.map((m) => m.creator_id))];
  const [{ data: people }, { data: reads }] = await Promise.all([
    ids.length ? db.from("profiles").select("id, full_name").in("id", ids) : Promise.resolve({ data: [] }),
    ids.length ? db.from("noni_message_reads").select("creator_id, noni_read_at").in("creator_id", ids) : Promise.resolve({ data: [] }),
  ]);
  const names = new Map(((people ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name?.trim() || "Creator"]));
  const readAt = new Map(((reads ?? []) as { creator_id: string; noni_read_at: string | null }[]).map((r) => [r.creator_id, r.noni_read_at]));

  const threads: NoniThread[] = ids.map((id) => {
    const own = messages.filter((m) => m.creator_id === id);
    const seen = readAt.get(id) ?? null;
    const last = own[own.length - 1];
    return {
      creatorId: id,
      name: names.get(id) ?? "Creator",
      messages: own.map((m) => ({ id: m.id, fromNoni: m.from_noni, body: m.body, at: m.created_at })),
      lastAt: last.created_at,
      unread: own.filter((m) => !m.from_noni && (!seen || m.created_at > seen)).length,
      /* The creator wrote last: it waits on Noni. */
      waiting: !last.from_noni,
    };
  });
  threads.sort((a, b) => Number(b.waiting) - Number(a.waiting) || b.lastAt.localeCompare(a.lastAt));
  return <MessagesView threads={threads} initial={creator ?? null} />;
}
