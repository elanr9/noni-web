import { AppStep } from "@/components/admin/app/AppStep";
import { getSessionProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/* The setup step: get the iPhone app (TestFlight while in beta). Reached
   from the Onboarding checklist. */
export default async function AdminAppPage() {
  const { profile } = await getSessionProfile();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <AppStep companyId={profile?.active_company_id ?? ""} email={user?.email ?? ""} name={profile?.full_name ?? ""} />;
}
