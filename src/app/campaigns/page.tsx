import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/* Creators use Noni on the mobile app only (owner, 2026-11-29). The website's
   campaigns board (components/creator/CampaignsBoard) is no longer reached;
   anyone landing here is told to use the app. */
export default function CampaignsPage() {
  redirect("/mobile");
}
