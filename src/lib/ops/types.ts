/* Data shapes for the /ops console, extracted from
   design_handoff_ops_console/OpsApp.jsx. Every agent builds against these. */

export type CompanyStatus = "Active" | "Invite pending";
export type PersonStatus = "Active" | "Onboarded" | "Pending" | "Invite pending";
export type InviteStatus = "Pending" | "Accepted" | "Expired";
export type StatusLike = CompanyStatus | PersonStatus | InviteStatus;

export type Role = "Company admin" | "Campaign manager" | "Creator";
export type PostFormat = "Video" | "Carousel";
export type BriefStatus = "Active" | "Archived";

export interface CompanyAdmin {
  name: string;
  email: string;
}

export interface CompanyDeltas {
  views?: string;
  posts?: string;
  campaigns?: string;
  creators?: string;
}

export interface Company {
  id: string;
  name: string;
  logoPath?: string | null;
  website: string;
  admin: CompanyAdmin;
  admins: number;
  creators: number;
  managers: number;
  campaigns: number;
  posts: number;
  /** Display string, e.g. "1.2M" or "—" while an invite is pending. */
  views: string;
  status: CompanyStatus;
  joined: string;
  /** Weekly views series (thousands), 12 points; empty while invite pending. */
  series: number[];
  deltas: CompanyDeltas;
  formats: Partial<Record<PostFormat, number>>;
}

export interface Person {
  id: string;
  /** Company id, e.g. "c1". */
  company: string;
  role: Role;
  name: string;
  email: string;
  phone: string;
  status: PersonStatus;
  joined: string;
  /** Creators only. */
  posts?: number;
  /** Creators only, raw view count. */
  viewsN?: number;
  /** A campaign manager or admin who also creates for this company. */
  canCreate?: boolean;
}

/** One seat a person holds or held. A person in several companies has one
    Person row per active seat; this lists them all, removed ones included. */
export interface PersonMembership {
  /** Company id. */
  company: string;
  role: Role;
  canCreate: boolean;
  joined: string;
  /** Formatted removal date, or null while the seat is active. */
  removed: string | null;
}

export interface PlatformStats {
  views: number;
  saves: number;
  likes: number;
}

export interface Post {
  id: string;
  /** Company id. */
  company: string;
  title: string;
  /** Creator display name, matches Person.name. */
  creator: string;
  format: PostFormat;
  viewsN: number;
  earned: number;
  /** Display date, e.g. "Aug 9". */
  date: string;
  /** Day of month in August 2026. */
  day: number;
  link: string;
  tt: PlatformStats;
  ig: PlatformStats;
  sales: number;
}

export interface DayActivity {
  sales: number;
  downloads: number;
  views: number;
}

/** Company id → day of month → that day's activity. */
export type CompanyDays = Record<string, Record<number, DayActivity>>;

export interface TopUp {
  amt: number;
  date: string;
}

export interface CompanyBilling {
  monthly: number;
  spent: number;
  topups: TopUp[];
  /** First name the "top up" ping goes to, e.g. "Dana". */
  pingTo: string;
  /** Stored subscription_plan ("premium_annual", "enterprise"), or null. */
  plan?: string | null;
  /** True when the plan is a live Stripe subscription the company pays by
      card; ops cannot overwrite those. */
  stripePlan?: boolean;
  /** subscription_status ("none", "active", ...). */
  status?: string;
  /** Plan agreed on the call, waiting for the company to start it. */
  offerPlan?: string | null;
  /** When the plan link was last emailed, e.g. "Nov 24". */
  offerSent?: string | null;
  /** Credits on the balance right now, in dollars. */
  balance?: number;
  /** Next monthly budget bill, e.g. "Dec 24", or null when none is scheduled. */
  nextBill?: string | null;
  /** Recent monthly budget bills, newest first. */
  budgetBills?: BudgetBill[];
  /** Nothing deposited or invoiced yet: the next budget invoice has no fee. */
  firstDeposit?: boolean;
}

export interface BudgetBill {
  /** Month the bill is for, e.g. "Dec 2026". */
  period: string;
  budget: number;
  leftover: number;
  amount: number;
  status: "billing" | "open" | "paid" | "skipped" | "void" | "failed";
  error?: string | null;
}

export interface Brief {
  id: string;
  /** Company id. */
  company: string;
  title: string;
  format: PostFormat;
  status: BriefStatus;
  /** Day of month in August 2026. */
  day: number;
  hook: string;
  script: string;
  caption: string;
}

export interface Invite {
  id: string;
  name: string;
  email: string;
  /** Company display name. */
  company: string;
  /** Display string, e.g. "2 days ago", "Jul 14", "Just now". */
  sent: string;
  status: InviteStatus;
  /** Invited role display label; defaults to "Company admin". */
  role?: string;
}

export interface BrainDoc {
  name: string;
  sub: string;
  words: number;
  updated: string;
  owner: "human" | "ai";
  preview: string;
}

export interface InspirationAccount {
  handle: string;
  platform: "tiktok" | "instagram";
  kind: "Reference" | "Discovered";
}

export interface BriefWeek {
  /** Display label, e.g. "Aug 2 · 8". */
  label: string;
  /** Days of month covered, Sun–Sat. */
  days: number[];
}
