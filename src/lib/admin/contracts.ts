import { createServiceClient } from "@/lib/supabase/service";

/* Every creator agreement a company has: signed, or sent and waiting on the
   creator. One row per creator per campaign, newest first. Call only after
   the /admin gate; the company id comes from the signed-in admin's seat. */

export type ContractState = "signed" | "waiting" | "ended";

export interface ContractRow {
  id: string;
  creatorId: string;
  creator: string;
  campaign: string;
  state: ContractState;
  /** When it was signed, or when it was sent for the ones still waiting. */
  at: string | null;
  startDate: string | null;
}

export async function getCompanyContracts(companyId: string): Promise<ContractRow[]> {
  if (!companyId) return [];
  const supabase = createServiceClient();
  /* Signed and ended: the permanent copies (migration 187), which stay after
     a creator leaves, signs a newer agreement or deletes their account.
     Waiting: agreements sent and not signed yet. */
  const [{ data: kept }, { data: open }] = await Promise.all([
    supabase
      .from("signed_agreements" as never)
      .select("id, creator_id, creator_name, signed_name, campaign_title, signed_at, start_date, ended_at")
      .eq("company_id", companyId)
      .order("signed_at", { ascending: false }),
    supabase
      .from("marketplace_applications" as never)
      .select("id, creator_id, listing_id, decided_at, updated_at, start_date")
      .eq("company_id", companyId)
      .in("status", ["offered", "invited"])
      .is("signed_at", null)
      .not("contract_body", "is", null)
      .order("updated_at", { ascending: false }),
  ]);
  const signed = (kept ?? []) as unknown as {
    id: string;
    creator_id: string;
    creator_name: string | null;
    signed_name: string;
    campaign_title: string | null;
    signed_at: string;
    start_date: string | null;
    ended_at: string | null;
  }[];
  const waiting = (open ?? []) as unknown as {
    id: string;
    creator_id: string;
    listing_id: string;
    decided_at: string | null;
    updated_at: string;
    start_date: string | null;
  }[];

  const [{ data: people }, { data: listings }] = waiting.length
    ? await Promise.all([
        supabase.from("profiles").select("id, full_name").in("id", [...new Set(waiting.map((a) => a.creator_id))]),
        supabase.from("marketplace_listings" as never).select("id, title").in("id", [...new Set(waiting.map((a) => a.listing_id))]),
      ])
    : [{ data: [] }, { data: [] }];
  const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || "Creator"]));
  const titles = new Map(((listings ?? []) as unknown as { id: string; title: string | null }[]).map((l) => [l.id, l.title?.trim() || "Campaign"]));

  return [
    ...waiting.map((a): ContractRow => ({
      id: a.id,
      creatorId: a.creator_id,
      creator: names.get(a.creator_id) ?? "Creator",
      campaign: titles.get(a.listing_id) ?? "Campaign",
      state: "waiting",
      at: a.decided_at ?? a.updated_at,
      startDate: a.start_date,
    })),
    ...signed.map((s): ContractRow => ({
      id: s.id,
      creatorId: s.creator_id,
      creator: s.creator_name?.trim() || s.signed_name,
      campaign: s.campaign_title?.trim() || "Campaign",
      state: s.ended_at ? "ended" : "signed",
      at: s.signed_at,
      startDate: s.start_date,
    })),
  ];
}
