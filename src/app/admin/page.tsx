import { redirect } from "next/navigation";

import { SetupChecklist } from "@/components/admin/todo/SetupChecklist";
import { PageHead } from "@/components/kit";
import { getAdminData } from "@/lib/admin/data";
import { deriveSetupStatus } from "@/lib/admin/setup";
import { getSessionProfile } from "@/lib/auth";

/* Onboarding tab: the setup to-do. */
export default async function AdminOnboardingPage() {
  const { profile } = await getSessionProfile();
  const data = await getAdminData(profile?.active_company_id ?? "");
  const setup = deriveSetupStatus(data);

  /* Tab retirement: once setup is done this tab no longer exists. */
  if (setup.complete) redirect("/admin/analytics");

  return (
    <div>
      <PageHead title={`Set up ${data.company.name}`} />
      <SetupChecklist companyId={data.company.id} steps={setup.steps} />
    </div>
  );
}
