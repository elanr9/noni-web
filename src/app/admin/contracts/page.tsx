import { ContractsView } from "@/components/admin/contracts/ContractsView";
import { getCompanyContracts, getTermsProgress } from "@/lib/admin/contracts";
import { getSessionProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

/* Every creator agreement the company has. The /admin layout gates the page. */
export default async function AdminContractsPage() {
  const { profile } = await getSessionProfile();
  const companyId = profile?.active_company_id ?? "";
  const [rows, progress] = await Promise.all([getCompanyContracts(companyId), getTermsProgress(companyId)]);
  return <ContractsView rows={rows} progress={progress} />;
}
