import { CreatorsView } from "@/components/ops/creators/CreatorsView";
import { OpsShell } from "@/components/ops/OpsShell";
import type { CreatorRow, CreatorStage } from "@/lib/ops/creators-shared";

/* Dev preview of /ops/creators with sample people. 404 in production through
   the /internal layout. ?n= sets how many. */
const NAMES = ["Ava Lindqvist", "Marcus Bell", "Priya Raman", "Theo", "Sofia Castellanos Rivera", "Jun Park", "Nadia"];
const PLACES = ["Weston, Florida", null, "Birmingham, Alabama", "New York, New York", null];
const STAGES: CreatorStage[] = ["signed_up", "campaign", "profile", "applied"];

const creator = (i: number): CreatorRow => {
  const name = NAMES[i % NAMES.length];
  const stage = STAGES[i % STAGES.length];
  const slug = name.toLowerCase().replace(/\s+/g, ".");
  return {
    id: `c-${i}`,
    name,
    email: `${slug}${i}@example.com`,
    phone: i % 3 ? "+13055550142" : null,
    photo: null,
    tiktok: stage === "signed_up" ? null : slug,
    instagram: stage === "signed_up" ? null : slug,
    location: PLACES[i % PLACES.length],
    country: "US",
    birthYear: 2003,
    experience: "some",
    foundVia: "instagram",
    niches: stage === "signed_up" ? [] : ["entertainment", "fitness", "lifestyle", "music", "sports"],
    stage,
    campaigns:
      stage === "campaign"
        ? [{ name: "FieldVision", status: "joined" }]
        : stage === "applied"
          ? ["FieldVision", "Harbor", "Northwind", "Quill"].map((n) => ({ name: n, status: "applied" }))
          : [],
    hasSeat: stage === "campaign",
    signedUp: new Date(Date.UTC(2026, 11, 14, 22) - i * 9 * 3600_000).toISOString(),
    lastSignIn: "2026-12-14T15:00:00Z",
  };
};

export default async function OpsCreatorsPreview({ searchParams }: { searchParams: Promise<{ n?: string }> }) {
  const { n } = await searchParams;
  return (
    <OpsShell name="Riley Chen" searchData={{ companies: [], people: [], invites: [] }}>
      <CreatorsView creators={Array.from({ length: n ? Number(n) : 23 }, (_, i) => creator(i))} />
    </OpsShell>
  );
}
