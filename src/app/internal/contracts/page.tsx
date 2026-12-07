import { AdminShell } from "@/components/admin/AdminShell";
import { ContractsView } from "@/components/admin/contracts/ContractsView";
import type { ContractRow } from "@/lib/admin/contracts";
import type { TermsProgress } from "@/lib/pay-changes";

/* Dev preview of /admin/contracts with sample rows. 404 in production
   through the /internal layout. */
const NAMES = ["Maya Chen", "Jordan Alvarez", "Priya Nair", "Tom Becker", "Lena Fischer", "Sam Okafor", "Ava Rossi", "Noah Kim", "Zoe Martin", "Eli Park", "Ruth Cole"];
const ROWS: ContractRow[] = NAMES.map((creator, i) => ({
  id: `a-${i}`,
  creatorId: `c-${i}`,
  creator,
  campaign: "Tattoo ideas in seconds",
  state: i < 8 ? "signed" : i < 10 ? "waiting" : "ended",
  at: new Date(Date.UTC(2026, 10, 26 - i, 15)).toISOString(),
  startDate: i === 8 ? "2026-12-12" : null,
  ...(i === 8 ? { update: "pending" as const } : {}),
}));

/* A change to the campaign's terms that creators are still signing. */
const PROGRESS: TermsProgress = {
  change: { id: "ch", lines: [{ key: "video", label: "A video", from: "$10", to: "$15", worse: false }], worse: false, via: "company", starts_on: "2026-12-12", sign_by: "2026-12-12", created_at: "2026-12-05T15:00:00Z" },
  creators: NAMES.slice(0, 5).map((name, i) => ({ update_id: `u-${i}`, creator_id: `c-${i}`, name, status: i < 2 ? "signed" : "pending", signed_at: null, sign_by: "2026-12-12" })),
};

/* The standard agreement text, as the server writes it for a campaign. */
const AGREEMENT = "1. The work. The Creator makes short videos and posts for the Company from the briefs in Noni and posts them on the Creator's own accounts. The Creator must post 2 to 3 posts a day. This is required, not a target. If the Creator posts fewer than 2 posts on a day they are due, the Company may end this agreement at once. The first post is due within 3 days of signing.\n\n2. Pay. The Company pays the Creator through Noni.\nVideo: $10 once it is live and has 1,000 views on TikTok or Instagram\nSlideshow: $5 once it is live and has 1,000 views on TikTok or Instagram\nViews: $1 for every 1,000 views, TikTok and Instagram combined, in the 30 days after posting, up to $300 a post\nPayout: every Sunday to the Creator's bank, once the Creator's payout setup is done\nOnly posts approved in Noni are paid. A slideshow is paid once the Company approves its music. Drafts and unpublished posts are not paid. A post that is deleted, made private or taken down by the platform within 30 days of posting is not paid. Expenses are not reimbursed. Noni counts the views and its count sets the pay. Pay comes from the budget the Company holds in Noni. These pay terms apply to every post the Creator hands in for review while this agreement is in effect, and they keep applying to those posts after it ends or is replaced.\n\n3. Approval. Every post is reviewed in Noni before it goes live. Posts stay up for at least 90 days.\n\n4. Content rights. The Creator keeps ownership of the content. The Creator gives the Company a worldwide, royalty free licence with no end date to use, copy, edit and share the content made under this agreement. The Company may repost it on its own social accounts, website and app store pages, run it as paid ads, cut it together with other clips, and add captions, music or its logo. The licence continues after this agreement ends, and the Creator will not ask for the content to be taken down.\n\n5. Name and face. The licence covers the Creator's name, handle, voice and likeness as they appear in the content.\n\n6. Ad codes. When the Company asks, the Creator gives it the platform's ad code for a post (TikTok Spark Ads, Instagram partnership ads) so the Company can run that post as an ad.\n\n7. Original work. The content is the Creator's own. It uses only music and sounds the platform clears for commercial use, and shows no other person, brand or copyrighted work without permission.\n\n8. Honesty. The Creator follows the brief, says only what the brief allows about the product, and gives only the Creator's honest opinion. The Creator labels the content as a paid partnership, clearly and in the post itself, as the FTC and each platform require. No bought views, likes or followers. The Company answers for what its briefs say about the product.\n\n9. Confidentiality. The Creator keeps briefs, unreleased product details and the terms of this agreement private.\n\n10. Independent contractor. The Creator is an independent contractor, not an employee, agent or partner of the Company or of Noni, and cannot sign or speak for either. The Creator chooses when and where to work, uses the Creator's own equipment, is free to work with others, and is responsible for the Creator's own taxes and insurance. The Creator is 18 or older.\n\n11. Tax forms. The Creator gives Noni a W-9 before the first payout, or a W-8BEN outside the United States. Noni sends a 1099-NEC for each year the Creator's pay reaches the IRS reporting amount.\n\n12. Noni. Noni is the software the Company and the Creator use. Noni is not a party to this agreement. It writes this agreement from the campaign's terms, keeps the signed copy, counts views and pays the Creator on the Company's behalf. The Company and the Creator answer to each other for what they promise here.\n\n13. Ending it. Either side can end this agreement at any time in Noni: the Company by removing the Creator, the Creator by leaving the campaign. Posts handed in for review before it ends are still paid under it once approved, and sections 4, 5, 7 and 9 stay.\n\n14. Whole agreement and changes. This is the whole agreement between the Company and the Creator for this campaign. It changes only by a new agreement signed in Noni. The Company can send the Creator a new agreement in Noni with the day it starts. One that lowers any pay, raises the views a post needs, asks for more posts a day, pays for fewer posts a day, changes the days posts are due or changes the Company's own section starts no sooner than 7 days after it is sent. A new agreement applies only once the Creator signs it, and only to posts handed in for review on or after the day it starts. The Creator has at least 7 days to sign. If the Creator has not signed by the day Noni shows, this agreement ends on that day as section 13 describes, and the Creator hands in no more posts until a new agreement is signed. The Noni Terms of Service apply to each side's use of Noni.\n\n15. Signing. Both sides agree to sign and receive this agreement electronically. The Company signs by accepting or inviting the Creator in Noni, or by sending a new agreement. The Creator signs by typing the Creator's full legal name and tapping Sign, which has the same effect as a handwritten signature. Each side can open and save the signed copy in Noni at any time.";

export default async function ContractsPreview({ searchParams }: { searchParams: Promise<{ plain?: string }> }) {
  /* ?plain=1 leaves the change out. */
  const { plain } = await searchParams;
  return (
    <AdminShell companyName="Inkbound AI" name="Preview" people={[]} setupRemaining={0} setupComplete>
      <ContractsView rows={ROWS} progress={plain ? null : PROGRESS} agreement={{ listingId: "preview", title: "Creator agreement", body: AGREEMENT, extraTerms: "" }} />
    </AdminShell>
  );
}
