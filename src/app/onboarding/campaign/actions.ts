"use server";

import { revalidatePath } from "next/cache";

import { saveListing } from "@/app/manager/market/actions";
import { getSessionProfile, isCompanyAdmin, isPlatformAdmin } from "@/lib/auth";
import { TERM_FLOORS, type CampaignTerms } from "@/lib/campaign-terms";
import { isStaleCompany, STALE_COMPANY_ERROR } from "@/lib/stale-company";
import type { Json } from "@/lib/supabase/database.types";
import { createServiceClient } from "@/lib/supabase/service";

export type CampaignChatAnswers = Pick<
  CampaignTerms,
  "video_post_cents" | "static_post_cents" | "cents_per_1k_views" | "view_pay_cap_cents" | "min_views" | "posts_per_day_min" | "posts_per_day_max"
> & { platforms: string[] };

const whole = (n: number) => Number.isFinite(n) && Number.isInteger(n);

/** The end of the campaign chat: the pay and the posting ask are saved on
    the campaign, it opens to creators, and the company is marked as having
    set its campaign (companies.settings.campaign_set_at), so the Campaign
    page shows it from now on instead of the chat. */
export async function finishCampaignChat(
  renderedFor: string,
  listingId: string,
  a: CampaignChatAnswers,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { profile } = await getSessionProfile();
  const companyId = profile?.active_company_id;
  if (!companyId || !(isCompanyAdmin(profile) || isPlatformAdmin(profile))) return { ok: false, error: "Company admins only." };
  if (isStaleCompany(companyId, renderedFor)) return { ok: false, error: STALE_COMPANY_ERROR };

  const numbers = [a.video_post_cents, a.static_post_cents, a.cents_per_1k_views, a.view_pay_cap_cents, a.min_views, a.posts_per_day_min, a.posts_per_day_max];
  if (!numbers.every(whole)) return { ok: false, error: "Use whole numbers." };
  if (a.video_post_cents < TERM_FLOORS.video_post_cents) return { ok: false, error: "A video pays at least $10." };
  if (a.static_post_cents < TERM_FLOORS.static_post_cents) return { ok: false, error: "A slideshow pays at least $5." };
  if (a.cents_per_1k_views < TERM_FLOORS.cents_per_1k_views) return { ok: false, error: "Views pay at least $1 per 1,000." };
  if (a.view_pay_cap_cents < 0 || a.min_views < 0) return { ok: false, error: "That number is too low." };
  const lo = Math.min(7, Math.max(1, a.posts_per_day_min));
  const hi = Math.min(7, Math.max(lo, a.posts_per_day_max));
  const platforms = a.platforms.filter((p) => p === "tiktok" || p === "instagram");
  if (platforms.length === 0) return { ok: false, error: "Pick a platform." };

  const saved = await saveListing(listingId, {
    video_post_cents: a.video_post_cents,
    static_post_cents: a.static_post_cents,
    cents_per_1k_views: a.cents_per_1k_views,
    view_pay_cap_cents: a.view_pay_cap_cents,
    min_views: a.min_views,
    posts_per_day_min: lo,
    posts_per_day_max: hi,
    platforms,
    status: "open",
  });
  if (!saved.ok) return saved;

  const service = createServiceClient();
  const { data } = await service.from("companies").select("settings").eq("id", companyId).maybeSingle();
  const settings =
    data?.settings && typeof data.settings === "object" && !Array.isArray(data.settings)
      ? (data.settings as Record<string, Json | undefined>)
      : {};
  const { error } = await service
    .from("companies")
    .update({ settings: { ...settings, campaign_set_at: new Date().toISOString() } })
    .eq("id", companyId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin", "layout");
  return { ok: true };
}
