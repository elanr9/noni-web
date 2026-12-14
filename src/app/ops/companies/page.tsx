import { CompaniesView } from "@/components/ops/companies/CompaniesView";
import { getOpsData } from "@/lib/ops/data";
import { getPreviewCompanies } from "@/lib/ops/preview";

export default async function OpsCompaniesPage() {
  const [{ companies }, preview] = await Promise.all([getOpsData(), getPreviewCompanies()]);
  return <CompaniesView companies={companies} preview={preview} />;
}
