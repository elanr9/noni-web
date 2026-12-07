"use server";

import { revalidatePath } from "next/cache";

import { getSessionProfile, isPlatformAdmin } from "@/lib/auth";
import type { ChangeCreator, TermsChange, TermsNumbers, TermsPreview, TermsProgress, TermsRequest } from "@/lib/pay-changes";
import { createServiceClient } from "@/lib/supabase/service";

/* Creator pay on a company's ops page (migration 226). Noni sets any
   numbers here, without the floors a company's own editor holds. Saving
   puts the change on record and sends every creator who signed the old
   terms a new agreement with the day it starts. */

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export type CompanyPayData = {
  listingId: string | null;
  terms: TermsNumbers | null;
  /** Creators with a signed agreement that has not ended. */
  signed: number;
  request: TermsRequest | null;
  progress: TermsProgress | null;
  history: TermsChange[];
};

async function admin(): Promise<string | null> {
  const { userId, profile } = await getSessionProfile();
  return userId && isPlatformAdmin(profile) ? userId : null;
}

function plain(message: string): string {
  return message.replace(/^.*?ERROR:\s*/i, "");
}

type ListingRow = TermsNumbers & { id: string };
type ChangeRow = TermsChange & { listing_id: string };

export async function loadCompanyPay(companyId: string): Promise<Result<CompanyPayData>> {
  if (!(await admin())) return { ok: false, error: "Platform ops only." };
  const service = createServiceClient();
  const [{ data: listings, error }, { data: request }, { data: changes }, { count }] = await Promise.all([
    service
      .from("marketplace_listings" as never)
      .select("id, status, posts_per_day_min, posts_per_day_max, post_days, video_post_cents, static_post_cents, type_rates, cents_per_1k_views, view_pay_cap_cents, min_views, extra_terms")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true }),
    service
      .from("terms_requests" as never)
      .select("id, body, status, reply, created_at")
      .eq("company_id", companyId)
      .eq("status", "open")
      .maybeSingle(),
    service
      .from("campaign_term_changes" as never)
      .select("id, listing_id, lines, worse, via, starts_on, sign_by, created_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(40),
    service
      .from("signed_agreements" as never)
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .is("ended_at", null),
  ]);
  if (error) return { ok: false, error: error.message };
  const rows = (listings ?? []) as unknown as (ListingRow & { status: string })[];
  const listing = rows.find((l) => l.status === "open") ?? rows[0] ?? null;
  const history: TermsChange[] = ((changes ?? []) as unknown as ChangeRow[]).map((c) => ({
    id: c.id,
    lines: c.lines,
    worse: c.worse,
    via: c.via,
    starts_on: c.starts_on,
    sign_by: c.sign_by,
    created_at: c.created_at,
  }));

  let progress: TermsProgress | null = null;
  if (history.length > 0) {
    const { data: updates } = await service
      .from("agreement_updates" as never)
      .select("id, change_id, creator_id, status, signed_at, sign_by, sent_at")
      .eq("company_id", companyId)
      .in("status", ["pending", "overdue", "signed"])
      .order("sent_at", { ascending: true });
    const all = (updates ?? []) as unknown as { id: string; change_id: string; creator_id: string; status: ChangeCreator["status"]; signed_at: string | null; sign_by: string }[];
    /* The newest change someone still has to sign; else the newest change. */
    const open = history.find((c) => all.some((u) => u.change_id === c.id && u.status !== "signed"));
    const change = open ?? history[0];
    const mine = all.filter((u) => u.change_id === change.id);
    const { data: people } = mine.length
      ? await service.from("profiles").select("id, full_name").in("id", [...new Set(mine.map((u) => u.creator_id))])
      : { data: [] };
    const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || "Creator"]));
    progress = {
      change,
      creators: mine
        .map((u) => ({ update_id: u.id, creator_id: u.creator_id, name: names.get(u.creator_id) ?? "Creator", status: u.status, signed_at: u.signed_at, sign_by: u.sign_by }))
        .sort((a, b) => Number(a.status === "signed") - Number(b.status === "signed")),
    };
  }

  return {
    ok: true,
    data: {
      listingId: listing?.id ?? null,
      terms: listing
        ? {
            posts_per_day_min: listing.posts_per_day_min,
            posts_per_day_max: listing.posts_per_day_max,
            post_days: listing.post_days ?? [0, 1, 2, 3, 4, 5, 6],
            video_post_cents: listing.video_post_cents,
            static_post_cents: listing.static_post_cents,
            type_rates: listing.type_rates ?? {},
            cents_per_1k_views: listing.cents_per_1k_views,
            view_pay_cap_cents: listing.view_pay_cap_cents,
            min_views: listing.min_views,
            extra_terms: listing.extra_terms ?? null,
          }
        : null,
      signed: count ?? 0,
      request: (request as unknown as TermsRequest | null) ?? null,
      progress,
      history,
    },
  };
}

/** The lines that would move and the days the change can start on. Nothing is saved. */
export async function previewCompanyPay(listingId: string, terms: TermsNumbers): Promise<Result<TermsPreview>> {
  if (!(await admin())) return { ok: false, error: "Platform ops only." };
  const { data, error } = await createServiceClient().rpc("terms_preview" as never, { p_listing_id: listingId, p_patch: terms, p_floors: false } as never);
  if (error) return { ok: false, error: plain(error.message) };
  return { ok: true, data: data as unknown as TermsPreview };
}

/** Saves the terms. Creators who signed the old ones get the new agreement to sign. */
export async function saveCompanyPay(input: {
  companyId: string;
  listingId: string;
  terms: TermsNumbers;
  startsOn: string | null;
  requestId: string | null;
}): Promise<Result<{ changed: boolean }>> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "Platform ops only." };
  const { data, error } = await createServiceClient().rpc("ops_save_campaign_terms" as never, {
    p_listing_id: input.listingId,
    p_terms: input.terms,
    p_starts_on: input.startsOn,
    p_actor: actor,
    p_request_id: input.requestId,
  } as never);
  if (error) return { ok: false, error: plain(error.message) };
  revalidatePath(`/ops/companies/${input.companyId}`);
  return { ok: true, data: { changed: Boolean((data as { change_id?: string | null } | null)?.change_id) } };
}

/** Answers the company's ask without changing anything. */
export async function declinePayRequest(input: { companyId: string; requestId: string; reply: string }): Promise<Result<null>> {
  const actor = await admin();
  if (!actor) return { ok: false, error: "Platform ops only." };
  const { error } = await createServiceClient().rpc("ops_close_terms_request" as never, {
    p_id: input.requestId,
    p_actor: actor,
    p_reply: input.reply,
  } as never);
  if (error) return { ok: false, error: plain(error.message) };
  revalidatePath(`/ops/companies/${input.companyId}`);
  return { ok: true, data: null };
}
