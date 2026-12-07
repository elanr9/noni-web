import { redirect } from "next/navigation";

import { loadMarket } from "@/app/manager/market/actions";
import { CampaignChat } from "@/components/admin/campaign/CampaignChat";
import { getSessionProfile, isCompanyAdmin, isPlatformAdmin } from "@/lib/auth";
import { getThemeColor } from "@/lib/media-library";
import { createServiceClient } from "@/lib/supabase/service";

export const metadata = { title: "Your campaign · Noni" };
export const dynamic = "force-dynamic";

/* The "Set campaign requirements and pricing" onboarding step: a full
   screen chat, the same look as the company chat. Noni says what each
   number is and what most companies pick, the admin taps an answer, and the
   last tap opens the campaign. Written for someone who has never run UGC. */
export default async function CampaignChatPage() {
  const { userId, profile } = await getSessionProfile();
  if (!userId) redirect("/login?next=/onboarding/campaign");
  const companyId = profile?.active_company_id;
  if (!companyId || !(isCompanyAdmin(profile) || isPlatformAdmin(profile))) redirect("/admin");

  const [market, themeColor, { data: company }] = await Promise.all([
    loadMarket(),
    getThemeColor(companyId),
    createServiceClient().from("companies").select("intake").eq("id", companyId).maybeSingle(),
  ]);
  if (!market.ok || !market.data.listing) redirect("/admin/campaign?set=1");

  /* Already said in Get started: never asked twice. */
  const intake = (company?.intake as { platforms?: unknown } | null) ?? {};
  const known = Array.isArray(intake.platforms)
    ? intake.platforms.filter((p): p is string => p === "tiktok" || p === "instagram")
    : [];

  return (
    <CampaignChat
      companyId={companyId}
      listingId={market.data.listing.id}
      companyName={market.data.companyName}
      firstName={profile?.full_name?.trim().split(/\s+/)[0] ?? ""}
      themeColor={themeColor}
      knownPlatforms={known}
    />
  );
}
