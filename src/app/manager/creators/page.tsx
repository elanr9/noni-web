import { redirect } from "next/navigation";
import { CreatorsRoster } from "@/components/manager/creators/CreatorsRoster";
import { getSessionProfile } from "@/lib/auth";
import { getManagerContext } from "@/lib/manager/context";
import { listCreatorRoster } from "@/lib/manager/creators";
import { listWarmingCreators } from "@/lib/manager/warming";

export default async function ManagerCreatorsPage() {
  const { profile } = await getSessionProfile();
  if (!profile?.active_company_id) redirect("/login?next=/manager");
  const companyId = profile.active_company_id;
  const [context, roster, warming] = await Promise.all([
    getManagerContext(companyId),
    listCreatorRoster(companyId),
    listWarmingCreators(companyId),
  ]);

  return (
    <CreatorsRoster
      roster={roster}
      warming={warming}
      companyId={companyId}
      viewFinancials={context.access.viewFinancials}
      canInvite={context.access.inviteCreators}
    />
  );
}
