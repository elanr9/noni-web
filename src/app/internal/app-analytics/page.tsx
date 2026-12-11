import { AdminShell } from "@/components/admin/AdminShell";
import { AppAnalytics } from "@/components/admin/app-analytics/AppAnalytics";
import { getAppAnalytics } from "@/lib/admin/app-analytics";

/* Dev look at Analytics without signing in: ?company=<id> reads that
   company's real numbers, and with none the page is the empty state. Never
   sample data. 404 in production through the /internal layout. */
export default async function AppAnalyticsPreviewPage({ searchParams }: { searchParams: Promise<{ company?: string; tab?: string }> }) {
  const { company, tab } = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const data = company ? await getAppAnalytics(company) : { today, days: [], posts: [], creators: [], progress: { creators: [], posts: [] }, sales: false, signups: false };
  return (
    <AdminShell companyName="Inkbound AI" name="Preview" people={[]} setupRemaining={0} setupComplete>
      <AppAnalytics data={data} initialTab={tab === "creators" || tab === "posts" ? tab : "analytics"} />
    </AdminShell>
  );
}
