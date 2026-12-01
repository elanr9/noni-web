import { AccountTemplateView } from "@/components/admin/accounts/AccountTemplateView";
import { ACCOUNT_TEMPLATE_BUCKET, readAccountTemplate } from "@/lib/account-template";
import { getSessionProfile } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

/* What creators copy when they make their accounts for this company. The
   /admin layout gates the page. */
export default async function AdminAccountsPage() {
  const { profile } = await getSessionProfile();
  const companyId = profile?.active_company_id ?? "";
  const db = createServiceClient();
  const { data } = companyId
    ? await db.from("companies").select("settings, website").eq("id", companyId).maybeSingle()
    : { data: null };
  const { examplePath, ...fields } = readAccountTemplate(data?.settings ?? null);
  const signed = examplePath
    ? await db.storage.from(ACCOUNT_TEMPLATE_BUCKET).createSignedUrl(examplePath, 3600)
    : null;
  return (
    <AccountTemplateView
      companyId={companyId}
      initial={fields}
      website={((data as { website?: string | null } | null)?.website ?? "").trim()}
      exampleUrl={signed?.data?.signedUrl ?? null}
      firstName={(profile?.full_name ?? "").trim().split(/\s+/)[0] || "Sam"}
    />
  );
}
