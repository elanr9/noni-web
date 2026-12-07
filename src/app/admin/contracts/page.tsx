import { ContractsView } from "@/components/admin/contracts/ContractsView";
import type { BaseAgreement } from "@/components/admin/contracts/AgreementReader";
import { getCompanyContracts, getTermsProgress } from "@/lib/admin/contracts";
import { getSessionProfile } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

/* The agreement every creator of this company signs: the campaign's. */
async function baseAgreement(companyId: string): Promise<BaseAgreement | null> {
  if (!companyId) return null;
  const { data } = await createServiceClient()
    .from("marketplace_listings" as never)
    .select("id, contract_title, contract_body, extra_terms")
    .eq("company_id", companyId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  const l = data as { id: string; contract_title: string | null; contract_body: string | null; extra_terms: string | null } | null;
  if (!l?.contract_body?.trim()) return null;
  return { listingId: l.id, title: l.contract_title ?? "Creator agreement", body: l.contract_body, extraTerms: l.extra_terms ?? "" };
}

/* Every creator agreement the company has, and the agreement they sign.
   The /admin layout gates the page. */
export default async function AdminContractsPage() {
  const { profile } = await getSessionProfile();
  const companyId = profile?.active_company_id ?? "";
  const [rows, progress, agreement] = await Promise.all([
    getCompanyContracts(companyId),
    getTermsProgress(companyId),
    baseAgreement(companyId),
  ]);
  return <ContractsView rows={rows} progress={progress} agreement={agreement} />;
}
