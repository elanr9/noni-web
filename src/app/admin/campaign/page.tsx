import { loadMarket } from "@/app/manager/market/actions";
import { CompanyTabs } from "@/components/admin/CompanyTabs";
import { CampaignPanel } from "@/components/manager/market/MarketView";

export const dynamic = "force-dynamic";

/* The campaign as creators see it when they apply: the card, the pay, the
   job and the agreement. The /admin layout gates the page. */
export default async function AdminCampaignPage() {
  const r = await loadMarket();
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
