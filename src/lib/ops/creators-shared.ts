/* Shapes and sorting for /ops/creators, safe to import in the browser. */

/** How far a creator has got: each one is in exactly one stage. */
export type CreatorStage = "signed_up" | "profile" | "applied" | "campaign";

export interface CreatorCampaign {
  name: string;
  /** "joined" for a live seat, else the application's own status. */
  status: string;
}

export interface CreatorRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  photo: string | null;
  tiktok: string | null;
  instagram: string | null;
  location: string | null;
  country: string | null;
  birthYear: number | null;
  experience: string | null;
  foundVia: string | null;
  niches: string[];
  stage: CreatorStage;
  campaigns: CreatorCampaign[];
  /** Has a seat in a company, so /ops/users/[id] exists. */
  hasSeat: boolean;
  signedUp: string;
  lastSignIn: string | null;
}

export const STAGE_ORDER: readonly CreatorStage[] = ["signed_up", "profile", "applied", "campaign"];

export type CreatorSortKey = "signedUp" | "name" | "location" | "stage";
export interface CreatorSort {
  key: CreatorSortKey;
  desc: boolean;
}

export function sortCreators(rows: readonly CreatorRow[], { key, desc }: CreatorSort): CreatorRow[] {
  const dir = desc ? -1 : 1;
  return [...rows].sort((a, b) => {
    const newest = Date.parse(b.signedUp) - Date.parse(a.signedUp);
    if (key === "signedUp") return desc ? newest : -newest;
    if (key === "stage") return dir * (STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage)) || newest;
    const x = a[key];
    const y = b[key];
    /* Nobody without a location leads the list, either way round. */
    if (!x || !y) return x ? -1 : y ? 1 : newest;
    return dir * x.localeCompare(y) || newest;
  });
}

export function searchCreators(rows: readonly CreatorRow[], query: string): CreatorRow[] {
  const q = query.trim().toLowerCase().replace(/^@/, "");
  if (!q) return [...rows];
  const digits = q.replace(/\D/g, "");
  return rows.filter(
    (r) =>
      [r.name, r.email, r.tiktok, r.instagram, r.location, ...r.campaigns.map((c) => c.name)].some((v) =>
        v?.toLowerCase().includes(q),
      ) ||
      (digits.length >= 4 && /^[\d\s()+.-]+$/.test(q) && (r.phone ?? "").replace(/\D/g, "").includes(digits)),
  );
}
