import { redirect } from "next/navigation";

import { getSessionProfile, isCompanyAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

export const metadata = { title: "Set up your company · Noni" };

/* There is no onboarding chat for a company: the one chat is Get started
   (/apply), before the call. A company admin Noni invited is marked set up
   here, with the name ops typed on the invite, and goes straight to the
   dashboard's onboarding steps. */
export default async function OnboardingPage() {
  const { userId, profile } = await getSessionProfile();
  if (!userId) redirect("/login?next=/onboarding");
  if (!isCompanyAdmin(profile) || !profile?.active_company_id) redirect("/admin");
  if (profile.onboarded) redirect("/admin");

  const service = createServiceClient();
  const companyId = profile.active_company_id;
  const patch: { onboarded: true; full_name?: string } = { onboarded: true };

  if (!profile.full_name?.trim()) {
    /* The name ops typed on the invite, then the Google account's. */
    const { data: userRes } = await (await createClient()).auth.getUser();
    const email = userRes.user?.email?.toLowerCase() ?? "";
    const { data: invite } = await service
      .from("company_invites")
      .select("invited_name")
      .eq("company_id", companyId)
      .eq("email", email)
      .not("invited_name", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const meta = (userRes.user?.user_metadata ?? {}) as Record<string, unknown>;
    const name =
      (typeof invite?.invited_name === "string" ? invite.invited_name.trim() : "") ||
      (typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : "");
    if (name) patch.full_name = name;
  }

  await service.from("profiles").update(patch).eq("id", userId);
  await service
    .from("companies")
    .update({ onboarded_at: new Date().toISOString() })
    .eq("id", companyId)
    .is("onboarded_at", null);
  redirect("/admin");
}
