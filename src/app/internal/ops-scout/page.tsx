import { OpsShell } from "@/components/ops/OpsShell";
import { OpsScoutList, type OpsScoutRow } from "@/components/scout/OpsScoutList";

/* Dev preview of /ops/scout with sample rows. 404 in production through the
   /internal layout. */
const NAMES = ["Lumen Notes", "Stride Club", "Pantry Pal", "Driftwood", "Pocket Budget", "Glow Lab", "Looplay", "Kickback", "Fernway", "Tally", "Northbeam", "Quill", "Sprout", "Harbor", "Mint Fox", "Orbit", "Papertrail", "Cinder"];
const ROWS: OpsScoutRow[] = NAMES.map((name, i) => ({
  id: `c-${i}`,
  name,
  website: null,
  logoPath: null,
  matches: i % 4 === 1 ? 24 - i : 0,
  contacted: i % 4 === 1 ? 6 : 0,
  joined: i === 5 ? 2 : 0,
  lastRun: i === 9 ? { status: "searching", at: "2026-11-30T00:00:00Z" } : null,
  requested: i === 3,
}));

export default function OpsScoutPreview() {
  return (
    <OpsShell name="Riley Chen" searchData={{ companies: [], people: [], invites: [] }}>
      <OpsScoutList rows={ROWS} />
    </OpsShell>
  );
}
