import { TeamView } from "@/components/admin/team/TeamView";
import { getAdminData } from "@/lib/admin/data";
import { getSessionProfile } from "@/lib/auth";
import { listWarmingCreators } from "@/lib/manager/warming";

export default async function AdminTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { profile } = await getSessionProfile();
  const [data, warming] = await Promise.all([
    getAdminData(profile?.active_company_id ?? ""),
    listWarmingCreators(profile?.active_company_id ?? ""),
  ]);

  return (
    <TeamView
      start={(await searchParams).tab === "creators" ? "Creators" : "Managers"}
      companyId={data.company.id}
      managers={data.managers}
      creators={data.creators}
      warming={Object.fromEntries(warming.map((w) => [w.id, w.endsAt]))}
      managerAccess={data.company.managerAccess}
    />
  );
}
