import { createServiceClient } from "@/lib/supabase/service";

/* Preview campaigns (app migration 279): companies with settings.preview that
   sit on the creator apply screen while Noni is on TestFlight. Nobody runs
   them and nobody is accepted, so the only thing to see is who applied. */
export type PreviewCompanies = Record<string, { applicants: string[] }>;

export async function getPreviewCompanies(): Promise<PreviewCompanies> {
  const supabase = createServiceClient();
  const { data: companies } = await supabase
    .from("companies")
    .select("id")
    .eq("settings->>preview", "true");
  const ids = ((companies ?? []) as { id: string }[]).map((c) => c.id);
  const out: PreviewCompanies = Object.fromEntries(ids.map((id) => [id, { applicants: [] }]));
  if (ids.length === 0) return out;

  const { data: apps } = await supabase
    .from("marketplace_applications")
    .select("company_id, creator_id, created_at")
    .in("company_id", ids)
    .eq("status", "applied")
    .order("created_at", { ascending: false });
  const rows = (apps ?? []) as { company_id: string; creator_id: string }[];
  if (rows.length === 0) return out;

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in("id", [...new Set(rows.map((r) => r.creator_id))]);
  const nameOf = new Map(
    ((profiles ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name]),
  );
  for (const r of rows) out[r.company_id]?.applicants.push(nameOf.get(r.creator_id) || "No name");
  return out;
}
