import { LeadsView, type OpsLead } from "@/components/ops/leads/LeadsView";
import { OpsShell } from "@/components/ops/OpsShell";

/* Dev preview of /ops/leads with sample leads. 404 in production through the
   /internal layout. ?n= sets how many. */
const NAMES = ["FieldVision", "Lumen Notes", "Stride Club", "Pantry Pal", "Driftwood", "Pocket Budget"];
const lead = (company: string, i: number): OpsLead => ({
  id: `l-${i}`,
  name: ["Riley", "Sam", "Ava"][i % 3],
  email: `founders@${company.toLowerCase().replace(/\s/g, "")}.com`,
  company,
  website: `www.${company.toLowerCase().replace(/\s/g, "")}.com`,
  role: "Founder",
  answers: { goal: "signups", platforms: ["instagram", "tiktok"], creators_wanted: "5-10", launch: "this_week" },
  status: i % 3 === 0 ? "call_booked" : i === 4 ? "invited" : "new",
  finished_at: i === 2 ? null : "2026-11-25T00:00:00Z",
  call_booked_at: "2026-11-25T00:00:00Z",
  invited_at: null,
  subscribed_at: null,
  company_id: null,
  created_at: "2026-11-25T00:00:00Z",
});

export default async function OpsLeadsPreview({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { n } = await searchParams;
  return (
    <OpsShell name="Riley Chen" searchData={{ companies: [], people: [], invites: [] }}>
      <LeadsView leads={NAMES.slice(0, n ? Number(n) : 1).map(lead)} />
    </OpsShell>
  );
}
