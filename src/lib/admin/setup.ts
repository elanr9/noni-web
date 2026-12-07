/* The setup to-do, derived from the dataset. Everything a company has to
   do itself is a step here, never a card on some other page waiting to be
   found. The company sets itself up first and brings people in last:
   1. Plan: a running subscription (active or trialing). The creator budget
      is set by the Noni team and does not gate the step.
   2. Connections: done once both Stripe (sales) and Supabase (sign-ups)
      are connected, so every post shows what it brought in.
   2b. Company brain: done once the company has confirmed what Noni read
      off its site (what it sells, who for, the hook, what it does). The
      account template and every brief are written from it, so it comes
      before them (owner, 2026-12-07).
   3. Account template: done once what creators copy onto their new
      accounts is there: a username idea, the profile name, the bio and a
      screenshot of an account that gets it right.
   3b. Media: done once the media library holds at least one screenshot or
      recording of the product.
   The logo is never a step (owner, 2026-12-01): Noni takes it from the
   company's website by itself (company-logo-grab.ts), and it can be changed
   on the Company page.
   3c. Campaign: done once the campaign's pay and posting requirements are
      set and it has been opened to creators (owner, 2026-12-07).
   4. App: done once a company admin says they have the iPhone app (never
      from the account having used the app before this company). Always a step: the admin is a campaign manager too, and
      managing happens in the app.
   5. Creators: done once at least one creator is on the team.
   4b. Campaign manager: done once a campaign manager is on the team, or the
      admin says they will be the campaign manager themselves (owner,
      2026-12-07). It comes just before the first creator.
   When the company hands the campaigns to Noni (onboarding chat: "Noni runs
   it for us"), it is hands off: only the plan and the connections are its
   to do. Noni writes the company details, gets the screenshots and brings
   the creators in itself.
   The steps run in order: each one stays locked until the one before it
   is done, so there is always exactly one thing to do next.
   When every step is done the Onboarding tab retires: nav item, badge and
   search entry disappear and /admin redirects to /admin/analytics. */

import type { AdminDataset } from "./types";

export type SetupStepKey =
  | "billing"
  | "brain"
  | "campaign"
  | "managers"
  | "app"
  | "media"
  | "accounts"
  | "creators"
  | "scout"
  | "sales";

export interface SetupStep {
  key: SetupStepKey;
  done: boolean;
  title: string;
  /** What the reward card says when the step is finished. */
  doneTitle: string;
  /** One or two words for the step strip, e.g. "Plan". */
  short: string;
  /** Action pill label, e.g. "Open Billing". */
  action: string;
  /** Where the action pill navigates. */
  href: string;
}

export interface SetupStatus {
  /** Ordered steps. */
  steps: SetupStep[];
  doneCount: number;
  remaining: number;
  /** True retires the Onboarding tab everywhere. */
  complete: boolean;
}

export function deriveSetupStatus(dataset: AdminDataset): SetupStatus {
  const { onboarding } = dataset.company;
  const { subscription } = dataset.billing;
  const billingDone =
    subscription.status === "active" || subscription.status === "trialing";

  const creatorsDone = dataset.creators.length >= 1;

  const steps: SetupStep[] = [
    {
      key: "billing",
      done: billingDone,
      title: "Pick your plan",
      doneTitle: "Plan picked",
      short: "Plan",
      action: "Pick a plan",
      href: "/admin/billing",
    },
    {
      key: "sales",
      done: dataset.billing.stripeConnected && dataset.billing.supabaseConnected,
      title: "Connect Stripe and Supabase",
      doneTitle: "Stripe and Supabase connected",
      short: "Connections",
      action: "Connect",
      href: "/admin/billing?step=sales",
    },
    {
      key: "brain",
      done: dataset.company.brainConfirmed,
      title: "Confirm company brain",
      doneTitle: "Company brain confirmed",
      short: "Brain",
      action: "Confirm",
      href: "/onboarding/company",
    },
    {
      key: "accounts",
      done: dataset.company.accountsReady,
      title: "Set up creators",
      doneTitle: "Creators set up",
      short: "Creators",
      action: "Set up",
      href: "/admin/accounts",
    },
    {
      key: "media",
      done: dataset.company.mediaCount >= 1,
      title: "Add product media",
      doneTitle: "Media added",
      short: "Media",
      action: "Add media",
      href: "/onboarding/media",
    },
    {
      key: "campaign",
      done: dataset.company.campaignOpened,
      title: "Set campaign requirements and pricing",
      doneTitle: "Campaign open",
      short: "Campaign",
      action: "Set requirements",
      href: "/admin/campaign",
    },
    {
      key: "app",
      done: dataset.company.appRequested,
      title: "Get the iPhone app",
      doneTitle: "App ready",
      short: "App",
      action: "Get the app",
      href: "/admin/app",
    },
    {
      key: "managers",
      /* An admin who manages shows on the team as a campaign manager. */
      done: dataset.managers.length >= 1 || onboarding.selfIsManager,
      title: "Invite your first campaign manager",
      doneTitle: "Campaign manager set",
      short: "Manager",
      action: "Invite a manager",
      href: "/admin/team?tab=managers",
    },
    {
      key: "creators",
      done: creatorsDone,
      title: "Invite your first creator",
      doneTitle: "Invited first creator!",
      short: "Creator",
      action: "Invite a creator",
      href: "/admin/team?tab=creators",
    },
    {
      /* After the first creator: the company's first Scout search, so it
         sees where more creators come from (owner, 2026-12-07). */
      key: "scout",
      done: dataset.company.scoutSearched,
      title: "Complete first scout search",
      doneTitle: "First search done",
      short: "Scout",
      action: "Find creators",
      href: "/admin/scout",
    },
  ];

  const keep: SetupStepKey[] = ["billing", "sales", "app"];
  const shown = onboarding.runBy === "noni" ? steps.filter((s) => keep.includes(s.key)) : steps;

  const doneCount = shown.filter((s) => s.done).length;
  return {
    steps: shown,
    doneCount,
    remaining: shown.length - doneCount,
    complete: doneCount === shown.length,
  };
}
