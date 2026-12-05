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

export default async function ContractsPreview({ searchParams }: { searchParams: Promise<{ plain?: string }> }) {
  /* ?plain=1 leaves the change out. */
  const { plain } = await searchParams;
  return (
    <AdminShell companyName="Inkbound AI" name="Preview" people={[]} setupRemaining={0} setupComplete>
      <ContractsView rows={ROWS} progress={plain ? null : PROGRESS} />
    </AdminShell>
  );
}
