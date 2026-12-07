import { redirect } from "next/navigation";
import { NotOps } from "@/components/ops/NotOps";
import { OpsShell } from "@/components/ops/OpsShell";
import { ProfileModalHost } from "@/components/ops/users/ProfileModalHost";
import { getSessionProfile, isPlatformAdmin, listCompanySummaries } from "@/lib/auth";
import { getOpsData } from "@/lib/ops/data";

export default async function OpsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId, profile } = await getSessionProfile();
  if (!userId) redirect("/login?next=/ops");
  if (!isPlatformAdmin(profile)) return <NotOps email={profile?.email ?? null} />;

  const [data, memberships] = await Promise.all([getOpsData(), listCompanySummaries()]);
  /* Companies the platform account has itself joined as admin or manager. */
  const workspaces = memberships.flatMap((m) =>
    m.role === "company_admin" || m.role === "campaign_manager"
      ? [
          {
            title: m.name,
            subtitle: m.role === "company_admin" ? "Company admin" : "Campaign manager",
            href: m.role === "company_admin" ? "/admin" : "/manager",
            companyId: m.company_id,
          },
        ]
      : [],
  );
  const companyNames = Object.fromEntries(
    data.companies.map((c) => [c.id, c.name]),
  );

  return (
    <OpsShell
      userId={userId}
      name={profile?.full_name}
      workspaces={workspaces}
      searchData={{
        companies: data.companies,
        people: data.people,
        invites: data.invites,
      }}
    >
      {children}
      <ProfileModalHost companyNames={companyNames} />
    </OpsShell>
  );
}
