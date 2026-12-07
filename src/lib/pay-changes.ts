/* A change to a campaign's pay or posting terms (migration 226). Every
   creator who signed the old terms is sent a new agreement with the day it
   starts; the one they signed pays until then. A change that is worse for
   creators on any line starts no sooner than 7 days out, and everyone gets
   at least 7 days to sign. */

export type TermLine = {
  key: string;
  label: string;
  from: string | null;
  to: string | null;
  /** The creator is worse off by this line. */
  worse: boolean;
};

/** What saving a set of terms would do, before anything is saved. */
export type TermsPreview = {
  lines: TermLine[];
  worse: boolean;
  /** Creators who signed the current terms and sign again. */
  creators: number;
  today: string;
  min_start: string;
  max_start: string;
  starts_on: string;
  sign_by: string;
};

export type UpdateState = "pending" | "overdue" | "signed";

export type ChangeCreator = {
  update_id: string;
  creator_id: string;
  name: string;
  status: UpdateState;
  signed_at: string | null;
  sign_by: string;
};

export type TermsChange = {
  id: string;
  lines: TermLine[];
  worse: boolean;
  via: "company" | "noni";
  starts_on: string;
  sign_by: string;
  created_at: string;
};

/** Where the newest change stands. */
export type TermsProgress = {
  change: TermsChange;
  creators: ChangeCreator[];
};

export type TermsRequest = {
  id: string;
  body: string;
  status: "open" | "done" | "declined";
  reply: string | null;
  created_at: string;
};

/** The numbers a campaign pays and asks for. */
export type TermsNumbers = {
  posts_per_day_min: number;
  posts_per_day_max: number;
  post_days: number[];
  video_post_cents: number;
  static_post_cents: number;
  /** Cents per post for a long text post, a talking head or a green screen with a rate of its own. */
  type_rates?: Record<string, number>;
  cents_per_1k_views: number;
  view_pay_cap_cents: number;
  min_views: number;
  extra_terms: string | null;
};

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** "Dec 13" from a YYYY-MM-DD day or a timestamp, read as written (no timezone shift). */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return "";
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function signedCount(creators: ChangeCreator[]): number {
  return creators.filter((c) => c.status === "signed").length;
}

export const UPDATE_LABEL: Record<UpdateState, string> = {
  pending: "Waiting",
  overdue: "Overdue",
  signed: "Signed",
};
