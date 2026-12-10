/* Fake view flags (app migration 261). The server watches every post's views
   and flags the ones that look bought; a campaign manager or company admin
   checks the post and settles the flag as real or fake. A flag never changes
   pay. */

export type ViewFlag = {
  id: string;
  post_id: string;
  assignment_id: string | null;
  creator_id: string | null;
  creator_name: string;
  post_title: string | null;
  post_url: string | null;
  platform: string | null;
  reason: "no_engagement" | "late_spike" | "far_above_usual";
  /** Views gained in the window. */
  gained: number;
  window_hours: number;
  /** Likes, comments, shares and saves gained in the window. */
  engaged: number;
  /** What the creator's other posts usually get; only for far_above_usual. */
  usual_views: number | null;
};

/** 12400 to "12.4k". */
export function compactViews(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}m`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1_000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return String(n);
}

/** "3 hours", "2 days". */
export function flagSpan(hours: number): string {
  if (hours < 48) return hours === 1 ? "1 hour" : `${hours} hours`;
  return `${Math.round(hours / 24)} days`;
}

/** Why it was flagged, when the two numbers do not already say it. */
export function flagReason(f: Pick<ViewFlag, "reason" | "usual_views">): string | null {
  if (f.reason === "late_spike") return "Jumped after days of no views";
  if (f.reason === "far_above_usual")
    return f.usual_views ? `Usual post gets ${compactViews(f.usual_views)}` : "Far above their usual post";
  return null;
}

export function toViewFlags(rows: unknown): ViewFlag[] {
  return (Array.isArray(rows) ? (rows as ViewFlag[]) : []).map((f) => ({
    ...f,
    gained: Number(f.gained),
    engaged: Number(f.engaged),
    usual_views: f.usual_views === null ? null : Number(f.usual_views),
  }));
}

/** The header's bell asks the flag pill to open a flag. */
export const VIEW_FLAG_EVENT = "noni:view-flag";
