"use server";

import { revalidatePath } from "next/cache";

import { canManageCampaigns, getSessionProfile, isPlatformAdmin } from "@/lib/auth";
import type { TermsPreview, TermsRequest } from "@/lib/pay-changes";
import { createClient } from "@/lib/supabase/server";

/* Pay changes from the company's side (migration 226). Every call runs as
   the signed-in user: the database functions check they manage the active
   company. */

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function gate(): Promise<string | null> {
  const { profile } = await getSessionProfile();
  if (!profile?.active_company_id || !(canManageCampaigns(profile) || isPlatformAdmin(profile))) return "Managers only.";
  return null;
}

function plain(message: string): string {
  if (/managers only/i.test(message)) return "Managers only.";
  return message.replace(/^.*?ERROR:\s*/i, "");
}

/** What saving this patch would change for creators who already signed. */
export async function previewTerms(listingId: string, patch: Record<string, unknown>): Promise<Result<TermsPreview>> {
  const denied = await gate();
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("campaign_terms_preview" as never, { p_listing_id: listingId, p_patch: patch } as never);
  if (error) return { ok: false, error: plain(error.message) };
  return { ok: true, data: data as unknown as TermsPreview };
}

/** The company's newest ask to Noni for pay its editor does not offer. */
export async function loadTermsRequest(): Promise<TermsRequest | null> {
  const { profile } = await getSessionProfile();
  const companyId = profile?.active_company_id;
  if (!companyId || (await gate())) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("terms_requests" as never)
    .select("id, body, status, reply, created_at")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as unknown as TermsRequest | null) ?? null;
}

export async function askNoni(body: string): Promise<Result<TermsRequest>> {
  const denied = await gate();
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_terms_change" as never, { p_body: body } as never);
  if (error) return { ok: false, error: plain(error.message) };
  return { ok: true, data: data as unknown as TermsRequest };
}

/** A push to every creator who has not signed the new agreement. Once a day each. */
export async function remindUnsigned(changeId: string): Promise<Result<number>> {
  const denied = await gate();
  if (denied) return { ok: false, error: denied };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("remind_agreement_updates" as never, { p_change_id: changeId } as never);
  if (error) return { ok: false, error: plain(error.message) };
  revalidatePath("/admin/contracts");
  return { ok: true, data: Number(data) || 0 };
}
