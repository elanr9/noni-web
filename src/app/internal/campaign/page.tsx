import { AdminShell } from "@/components/admin/AdminShell";
import { CompanyTabs } from "@/components/admin/CompanyTabs";
import { CampaignPanel } from "@/components/manager/market/MarketView";
import type { Listing } from "@/lib/manager/market";

/* Dev preview of /admin/campaign with a sample campaign. 404 in production
   through the /internal layout. Actions need a real session. */
const LISTING: Listing = {
  id: "l1",
  company_id: "x",
  status: "open",
  title: "Inkbound AI creators",
  tagline: "AI assistant that gets soccer players recruited",
  about: null,
  requirements: "You played or play soccer and can talk about getting recruited.",
  niches: ["education", "tech"],
  platforms: ["tiktok", "instagram"],
  posts_per_week: 14,
  posts_per_day_min: 2,
  posts_per_day_max: 3,
  video_post_cents: 1000,
  static_post_cents: 500, type_rates: { long_text: 500 },
  cents_per_1k_views: 100,
  view_pay_cap_cents: 30000,
  min_views: 500,
  brand_color: null,
  spots: 10,
  min_age: 18,
  start_days: 3,
  contract_title: "Creator agreement",
  contract_body: "Sample agreement text ".repeat(10),
  contract_version: 1,
  opened_at: "2026-11-21",
};

export default async function CampaignPreview({ searchParams }: { searchParams: Promise<{ noni?: string }> }) {
  /* ?noni=1: pay set by Noni, which the company reads and cannot edit. */
  const { noni } = await searchParams;
  const listing = noni ? ({ ...LISTING, video_post_cents: 0, static_post_cents: 0, cents_per_1k_views: 300, view_pay_cap_cents: 50000, terms_by_noni: true } as Listing) : LISTING;
  return (
    <AdminShell companyName="Inkbound AI" name="Preview" people={[]} setupRemaining={0} setupComplete>
      <CompanyTabs active="/admin/campaign" />
      <CampaignPanel initial={{ companyName: "Inkbound AI", logoUrl: null, website: "https://www.inkbound.ai", listing }} />
    </AdminShell>
  );
}
