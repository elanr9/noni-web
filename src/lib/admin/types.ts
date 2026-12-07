import type { Permissions } from "@/lib/permissions";

/* Data shapes for the /admin company dashboard, extracted from
   design_handoff_admin_app_web (AdminSetupApp.jsx, AdminSetupTabs.jsx,
   AdminAnalytics.jsx). The whole app works off one AdminDataset scoped to
   the signed-in admin's company. Independent of @/lib/ops on purpose. */

export type Platform = "tiktok" | "instagram";
export type PostFormat = "Video" | "Carousel";
export type MemberRole = "Campaign manager" | "Creator";
export type MemberStatus = "Active" | "Invite sent";
export type InviteStatus = "Pending" | "Accepted" | "Expired";
/* "managed" is Done for you: the Noni team runs the whole program. */
export type PlanTier = "starter" | "premium" | "managed" | "enterprise";
export type BillingCadence = "monthly" | "annual";
/** Self-serve Stripe plans (design_handoff_pricing_plans). Enterprise is
    sales-led and never goes through Checkout. */
export type SubscriptionPlan =
  | "starter_monthly"
  | "starter_annual"
  | "premium_monthly"
  | "premium_annual"
  | "managed_monthly"
  | "managed_annual";
export type BriefStatus = "Active" | "Archived";

/* Answers captured by the onboarding question flow (Agent B persists them).
   Zero manager/creator counts omit those setup steps; otherwise one invite
   is enough to mark the step done. */
export interface OnboardingAnswers {
  /** "Founder" | "Marketing" | "Content" | "Growth" | "Operations" | "Something else". */
  adminRole: string;
  doesUgc: boolean;
  creatorCount: number;
  managerCount: number;
  selfIsManager: boolean;
  /** Who runs the campaigns, from the onboarding chat (companies.intake.campaigns_run_by). */
  runBy?: "noni" | "me" | "team" | null;
}

/* Campaign manager access in the app. Company admins toggle these on Team.
   Persisted at companies.settings.manager_access:
   { view_financials, view_signups, invite_creators }. */
export interface ManagerAccess {
  viewFinancials: boolean;
  /** No longer shown or set on the web. Carried through untouched so a
      save of the other flags never changes what the app has stored. */
  viewSignups: boolean;
  inviteCreators: boolean;
}

export const DEFAULT_MANAGER_ACCESS: ManagerAccess = {
  viewFinancials: false,
  viewSignups: true,
  inviteCreators: false,
};

export function parseManagerAccess(settings: unknown): ManagerAccess {
  const root =
    settings && typeof settings === "object" && !Array.isArray(settings)
      ? (settings as Record<string, unknown>)
      : {};
  const raw =
    root.manager_access &&
    typeof root.manager_access === "object" &&
    !Array.isArray(root.manager_access)
      ? (root.manager_access as Record<string, unknown>)
      : {};
  return {
    viewFinancials: raw.view_financials === true,
    viewSignups: raw.view_signups !== false,
    inviteCreators: raw.invite_creators === true,
  };
}

export function managerAccessPayload(
  access: ManagerAccess,
): Record<string, boolean> {
  return {
    view_financials: access.viewFinancials,
    view_signups: access.viewSignups,
    invite_creators: access.inviteCreators,
  };
}

export interface AdminCompany {
  id: string;
  name: string;
  website: string;
  /** companies.logo_path in the public company-logos bucket. */
  logoPath: string | null;
  onboarding: OnboardingAnswers;
  managerAccess: ManagerAccess;
  /** Screenshots and recordings in the media library. */
  mediaCount: number;
  /** The company has confirmed what Noni knows about it (the brain summary). */
  brainConfirmed: boolean;
  /** Someone running the company asked for the iPhone app invite or signed in on the app. */
  appRequested: boolean;
  /** What creators copy onto their accounts is all there: a username idea, the name, the bio and the example screenshot. */
  accountsReady: boolean;
  /** The campaign has been opened to creators at least once. */
  campaignOpened: boolean;
  /** The company has run a Scout search. */
  scoutSearched: boolean;
}

export interface Member {
  id: string;
  role: MemberRole;
  name: string;
  email: string;
  status: MemberStatus;
  /** Display date, e.g. "Aug 2, 2026" or "Just now". */
  joined: string;
  /** Creators only. */
  posts?: number;
  /** Creators only, raw view count this month. */
  viewsN?: number;
  /** Creators only, dollars earned this month. */
  earned?: number;
  /** Campaign managers only: their company_members.permissions row. */
  permissions?: Permissions;
}

export interface AdminInvite {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  /** Display string, e.g. "2 days ago", "Just now". */
  sent: string;
  status: InviteStatus;
}

export interface PlatformStats {
  views: number;
  likes: number;
  saves: number;
}

export interface AdminPost {
  id: string;
  title: string;
  /** Creator display name, matches Member.name. */
  creator: string;
  format: PostFormat;
  /** Combined TikTok + Instagram views. */
  viewsN: number;
  /** Dollars paid for this post. */
  earned: number;
  /** Display date, e.g. "Aug 11". */
  publishedAt: string;
  /** Day of month in the current month, 0 when published earlier. */
  day: number;
  /** External post URL. */
  link: string;
  /** Thumbnail URL when one exists. */
  thumb: string | null;
  tt: PlatformStats;
  ig: PlatformStats;
}

export interface DayActivity {
  views: number;
  /** Dollars of sales attributed that day. */
  sales: number;
  /** Posts published that day, ids into AdminDataset.posts. */
  postIds: string[];
}

/** Day of month → that day's activity. Days with no activity are absent. */
export type DayActivityMap = Record<number, DayActivity>;

/** Stored company_billing.subscription_status values with a plan attached.
    active and trialing run normally; past_due is Stripe retrying a failed
    renewal (the company keeps working, Billing asks for a new card); unpaid
    means retries ran out and the paywall applies until the card is fixed. */
export type SubscriptionStatus = "active" | "trialing" | "past_due" | "unpaid";

export type Subscription =
  | { status: "none" }
  | {
      status: SubscriptionStatus;
      tier: PlanTier;
      cadence: BillingCadence;
      /** Effective dollars per month, e.g. 100 starter monthly, 75 starter
          annual. */
      price: number;
      /** Display date, e.g. "Sep 12, 2026". */
      renewsAt: string;
      cardBrand: string;
      cardLast4: string;
    };

export interface TopUp {
  amt: number;
  /** Display date, e.g. "Aug 4" or "Just now". */
  date: string;
  /** "topup" is a one-off backup top-up; "budget" is a monthly budget
      charge converted into credits. */
  kind: "topup" | "budget";
}

export interface AdminBilling {
  subscription: Subscription;
  /** Dollars, null while the admin has not set one. */
  monthlySpendLimit: number | null;
  spentThisMonth: number;
  creditBalance: number;
  autoTopUp: boolean;
  stripeConnected: boolean;
  /** The company's own Supabase project is connected, for sign-up counts. */
  supabaseConnected: boolean;
  /** Masked connected-account fragment shown on the Stripe card, e.g.
      "····1FVA". Null until Connect completes. */
  stripeAccountId: string | null;
  topUpHistory: TopUp[];
}

export interface BrainDoc {
  kind: "product" | "audience";
  title: string;
  body: string;
  /** Display date of the last edit, empty while the doc is empty. */
  updated: string;
}

export interface InspirationPost {
  id: string;
  url: string;
  caption: string;
  thumbnailUrl: string;
  views: number;
  likes: number;
  shares: number;
  hook: string;
  why: string;
}

export interface InspirationAccount {
  platform: Platform;
  handle: string;
  muted: boolean;
  posts: InspirationPost[];
}

export type ScreenshotShape = "phone" | "laptop";
export type ScreenshotSource = "upload" | "noni";

export interface FeatureScreenshot {
  id: string;
  url: string;
  source: ScreenshotSource;
  shape: ScreenshotShape;
}

export interface ProductFeature {
  id: string;
  name: string;
  sentence: string;
  screenshotUrl: string;
  /** Full library for this feature: admin uploads plus Noni-made shots. */
  screenshots: FeatureScreenshot[];
  score: number | null;
  reason: string;
  rank: number | null;
  /** One video idea per feature, stamped by the AI ranking. */
  ideaTitle: string;
  ideaExample: string;
  ideaAction: string;
}

export interface BriefTemplate {
  id: string;
  featureId: string;
  title: string;
  format: PostFormat;
  typeLabel: string;
  example: string;
  description: string;
  action: string;
  phrase: string;
}

/* Shown on campaign manager profile pages. */
export interface AdminBrief {
  id: string;
  title: string;
  format: PostFormat;
  status: BriefStatus;
  /** Display date, e.g. "Aug 9". */
  day: string;
  hook: string;
}

export interface Stat {
  label: string;
  value: string;
  delta: string;
}

/* Analytics stat strip: views / posts / paid to creators, each with a
   delta line. */
export interface StatStrip {
  views: Stat;
  posts: Stat;
  paidToCreators: Stat;
}

export interface AdminDataset {
  company: AdminCompany;
  managers: Member[];
  creators: Member[];
  invites: AdminInvite[];
  posts: AdminPost[];
  dayActivity: DayActivityMap;
  billing: AdminBilling;
  brainDocs: BrainDoc[];
  inspirationAccounts: InspirationAccount[];
  features: ProductFeature[];
  briefTemplates: BriefTemplate[];
  briefs: AdminBrief[];
  statStrip: StatStrip;
  /** 12-point weekly views series in thousands, oldest first. Feeds the
      analytics explorer's time ranges. */
  weeklyViews: number[];
}
