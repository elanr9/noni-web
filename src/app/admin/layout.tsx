import { redirect } from "next/navigation";

import { AdminShell, type AdminSearchPerson } from "@/components/admin/AdminShell";
import { AutoReadSite } from "@/components/admin/brain/AutoReadSite";
import { StepDoneWatcher } from "@/components/admin/todo/StepDoneWatcher";
import { TourHost } from "@/components/admin/tour/TourHost";
import { SwitchCompanyGate } from "@/components/SwitchCompanyGate";
import {
  getSessionProfile,
  isCampaignManager,
  isCompanyAdmin,
  isPlatformAdmin,
  isPlatformOnly,
  listCompanySummaries,
} from "@/lib/auth";
import { grabCompanyLogo } from "@/lib/company-logo-grab";
import { sawCompanyWelcome } from "@/lib/company-welcome";
import { companyPlanAccess, PLAN_PRICING, readBillingRow } from "@/lib/admin/billing";
import { getAdminData } from "@/lib/admin/data";
import { createServiceClient } from "@/lib/supabase/service";
import { deriveSetupStatus } from "@/lib/admin/setup";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId, profile } = await getSessionProfile();
  if (!userId) redirect("/login?next=/admin");
  const companies = await listCompanySummaries();
  /* The noni platform account runs the ops console. It opens a company
     dashboard only for a company it has joined. */
  if (isPlatformOnly(profile)) redirect("/ops");
  /* Campaign managers get their own dashboard. */
  if (isCampaignManager(profile)) redirect("/manager");
  /* Company admins run this dashboard; everyone else gets a friendly gate. */
  if (!isCompanyAdmin(profile)) {
    const canSwitch = companies.some((c) => c.role === "company_admin");
    return (
      <SwitchCompanyGate
        title="Company admins only"
        body={
          canSwitch
            ? "This company does not have you as its admin. Pick a company you run to open its dashboard."
            : "This account is signed in but is not a company admin. Creators run their work from the Noni app. If you should have admin access, ask your company admin for an invite."
        }
        companies={canSwitch ? companies : []}
        wanted={["company_admin"]}
      />
    );
  }
  /* Every company is invited by Noni after its call, so the admin lands
     here, on the onboarding steps, after the welcome (/onboarding, once). Only a plan ops sent that has not been
     started yet goes to /start first (Start subscription). A renewal that
     failed keeps the dashboard open with the payment strip. */
  if (
    isCompanyAdmin(profile) &&
    (!profile?.onboarded || !(await sawCompanyWelcome(userId, profile.active_company_id ?? "")))
  ) {
    redirect("/onboarding");
  }
  const access = await companyPlanAccess(profile?.active_company_id ?? "");
  if (!access.entitled && access.status !== "past_due" && access.status !== "unpaid") {
    const billing = await readBillingRow(profile?.active_company_id ?? "");
    if (typeof billing?.offer_plan === "string" && billing.offer_plan in PLAN_PRICING) redirect("/start");
  }

  const data = await getAdminData(profile?.active_company_id ?? "");
  /* No logo yet: Noni takes it from the company's website, once. */
  if (!data.company.logoPath && data.company.website) {
    const grabbed = await grabCompanyLogo(data.company.id);
    if (grabbed) data.company.logoPath = grabbed;
  }
  const setup = deriveSetupStatus(data);
  /* A company whose website Noni knows and has never read: the read starts
     the first time its dashboard opens, on whatever page that is. */
  let readSiteNow = false;
  if (data.company.id && data.company.website?.trim() && isCompanyAdmin(profile)) {
    const { count } = await createServiceClient()
      .from("brain_ingest" as never)
      .select("company_id", { count: "exact", head: true })
      .eq("company_id", data.company.id);
    readSiteNow = count === 0;
  }
  /* A renewal Stripe could not charge. */
  const sub = data.billing.subscription;
  const planBanner = sub.status === "past_due" || sub.status === "unpaid" ? ("payment_failed" as const) : null;
  const people: AdminSearchPerson[] = [...data.managers, ...data.creators].map(
    (m) => ({ id: m.id, name: m.name, role: m.role, status: m.status }),
  );

  return (
    <AdminShell
      companyName={data.company.name}
      name={profile?.full_name}
      people={people}
      setupRemaining={setup.remaining}
      setupComplete={setup.complete}
      dualRole={data.company.onboarding.selfIsManager}
      platform={isPlatformAdmin(profile)}
      companies={companies}
      planBanner={planBanner}
    >
      {children}
      <TourHost />
      <StepDoneWatcher companyId={data.company.id} steps={setup.steps} />
      {readSiteNow ? <AutoReadSite website={data.company.website} /> : null}
    </AdminShell>
  );
}
