import { redirect } from "next/navigation";

import { loadMarket } from "@/app/manager/market/actions";
import { getSessionProfile, isCompanyAdmin } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";
import { CompanyTabs } from "@/components/admin/CompanyTabs";
import { CampaignPanel } from "@/components/manager/market/MarketView";

export const dynamic = "force-dynamic";

/* The campaign as creators see it when they apply: the card, the pay, the
   job and the agreement. The /admin layout gates the page. */
export default async function AdminCampaignPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const r = await loadMarket();
  /* Nothing is filled in for a company: until it has answered the campaign
     chat, this page is the chat. */
  const { profile } = await getSessionProfile();
  const listing = r.ok ? r.data.listing : null;
  if (isCompanyAdmin(profile) && profile?.active_company_id && listing && (await searchParams).set !== "1") {
    const { data } = await createServiceClient().from("companies").select("settings").eq("id", profile.active_company_id).maybeSingle();
    const settings = (data?.settings as { campaign_set_at?: unknown } | null) ?? {};
    if (!settings.campaign_set_at) redirect("/onboarding/campaign");
  }
  return (
    <div>
      <CompanyTabs active="/admin/campaign" />
      {r.ok ? (
        <CampaignPanel initial={r.data} />
      ) : (
        <div className="text-[13.5px] font-semibold text-danger">{r.error}</div>
      )}
    </div>
  );
}
