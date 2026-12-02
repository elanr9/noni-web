import { AppAnalytics } from "@/components/admin/app-analytics/AppAnalytics";
import { getAppAnalytics } from "@/lib/admin/app-analytics";
import { getSessionProfile } from "@/lib/auth";

export default async function AdminAnalyticsPage() {
  const { profile } = await getSessionProfile();
  const companyId = profile?.active_company_id ?? "";
  const data = await getAppAnalytics(companyId);
  return <AppAnalytics data={data} />;
}
