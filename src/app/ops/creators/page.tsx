import { CreatorsView } from "@/components/ops/creators/CreatorsView";
import { getSessionProfile, isPlatformAdmin } from "@/lib/auth";
import { getCreators } from "@/lib/ops/creators";

export const dynamic = "force-dynamic";

/* Emails and phone numbers of everyone, so the page checks the account itself
   and does not lean on the layout. */
export default async function OpsCreatorsPage() {
  const { profile } = await getSessionProfile();
  if (!isPlatformAdmin(profile)) return null;
  return <CreatorsView creators={await getCreators()} />;
}
