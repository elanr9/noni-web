import { AdminShell } from "@/components/admin/AdminShell";
import { AppAnalytics } from "@/components/admin/app-analytics/AppAnalytics";

/* Dev preview of Analytics for a company with no live post yet: sample
   numbers under the Mock data label. 404 in production through the
   /internal layout. */
export default function AppAnalyticsPreviewPage() {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <AdminShell companyName="Inkbound" name="Riley Chen" people={[]} setupRemaining={0} setupComplete>
      <AppAnalytics data={{ today, days: [], posts: [], creators: [], sales: false, signups: false }} />
    </AdminShell>
  );
}
