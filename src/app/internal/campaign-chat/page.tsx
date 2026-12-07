import { CampaignChat } from "@/components/admin/campaign/CampaignChat";

/* Dev preview of the campaign chat. 404 in production through the /internal
   layout. Nothing is saved. ?platforms=1 skips the platforms question. */
export default async function CampaignChatPreview({ searchParams }: { searchParams: Promise<{ platforms?: string; color?: string }> }) {
  const sp = await searchParams;
  return (
    <CampaignChat
      preview
      companyId="preview"
      listingId="preview"
      companyName="Inkbound AI"
      firstName="Elan"
      themeColor={sp.color ? `#${sp.color}` : null}
      knownPlatforms={sp.platforms === "1" ? ["tiktok", "instagram"] : []}
    />
  );
}
