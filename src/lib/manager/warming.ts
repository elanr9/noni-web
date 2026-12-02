import { createServiceClient } from "@/lib/supabase/service";
import { signedMediaUrl } from "@/lib/manager/storage";
import type { WarmingCreator } from "@/lib/manager/warming-format";

export type { WarmingCreator } from "@/lib/manager/warming-format";

/** The company's creators warming up right now, the soonest ready first. */
export async function listWarmingCreators(companyId: string): Promise<WarmingCreator[]> {
  if (!companyId) return [];
  const db = createServiceClient();
  const { data } = await db
    .from("creator_warmups")
    .select("creator_id, ends_at")
    .eq("company_id", companyId)
    .gt("ends_at", new Date().toISOString())
    .order("ends_at");
  const rows = (data ?? []) as { creator_id: string; ends_at: string }[];
  if (rows.length === 0) return [];
  const { data: people } = await db
    .from("profiles")
    .select("id, full_name, avatar_path")
    .in("id", rows.map((r) => r.creator_id));
  const byId = new Map(
    ((people ?? []) as { id: string; full_name: string | null; avatar_path: string | null }[]).map((p) => [p.id, p]),
  );
  return Promise.all(
    rows.map(async (r) => {
      const p = byId.get(r.creator_id);
      return {
        id: r.creator_id,
        name: p?.full_name?.trim() || "Creator",
        avatarUrl: p?.avatar_path ? await signedMediaUrl("avatars", p.avatar_path).catch(() => null) : null,
        endsAt: r.ends_at,
      };
    }),
  );
}
