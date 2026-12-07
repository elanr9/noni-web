import { describe, expect, it } from "vitest";

import { MOCK_DATASET } from "./mock-data";
import { deriveSetupStatus } from "./setup";
import type { AdminDataset, Member } from "./types";

function member(overrides: Partial<Member> = {}): Member {
  return {
    id: "x",
    role: "Creator",
    name: "Test Person",
    email: "test@example.com",
    status: "Active",
    joined: "Aug 1, 2026",
    ...overrides,
  };
}

function dataset(overrides: Partial<AdminDataset> = {}): AdminDataset {
  return { ...MOCK_DATASET, ...overrides };
}

function withAnswers(
  base: AdminDataset,
  answers: Partial<AdminDataset["company"]["onboarding"]>,
): AdminDataset {
  return {
    ...base,
    company: {
      ...base.company,
      onboarding: { ...base.company.onboarding, ...answers },
    },
  };
}

const filledDocs: AdminDataset["brainDocs"] = [
  { kind: "product", title: "Product", body: "What we sell.", updated: "Aug 1" },
  { kind: "audience", title: "Audience", body: "Who buys.", updated: "Aug 1" },
];

const completeBilling: AdminDataset["billing"] = {
  subscription: {
    status: "active",
    tier: "starter",
    cadence: "annual",
    price: 75,
    renewsAt: "Aug 12, 2027",
    cardBrand: "Visa",
    cardLast4: "4242",
  },
  monthlySpendLimit: 1000,
  spentThisMonth: 0,
  creditBalance: 0,
  autoTopUp: false,
  stripeConnected: true,
  supabaseConnected: true,
  stripeAccountId: "····1FVA",
  topUpHistory: [],
};

const pastDue = {
  status: "past_due" as const,
  tier: "starter" as const,
  cadence: "annual" as const,
  price: 75,
  renewsAt: "Aug 12, 2027",
  cardBrand: "Visa",
  cardLast4: "4242",
};

describe("deriveSetupStatus", () => {
  it("orders the steps plan, connections, brain, account template, media, campaign, app, creators", () => {
    const status = deriveSetupStatus(MOCK_DATASET);
    expect(status.steps.map((s) => s.key)).toEqual([
      "billing",
      "sales",
      "brain",
      "accounts",
      "media",
      "campaign",
      "app",
      "managers",
      "creators",
      "scout",
    ]);
  });

  it("counts the mock dataset as 8 of 10 done (billing and sales pending)", () => {
    const status = deriveSetupStatus(MOCK_DATASET);
    expect(status.doneCount).toBe(8);
    expect(status.remaining).toBe(2);
    expect(status.complete).toBe(false);
    expect(status.steps.find((s) => s.key === "billing")?.done).toBe(false);
    expect(status.steps.find((s) => s.key === "creators")?.done).toBe(true);
  });

  it("requires a running subscription for the plan step, not a budget", () => {
    for (const noBudget of [{ monthlySpendLimit: null }, { monthlySpendLimit: 0 }]) {
      const ok = deriveSetupStatus(
        dataset({ billing: { ...completeBilling, ...noBudget } }),
      );
      expect(ok.steps.find((s) => s.key === "billing")?.done).toBe(true);
    }
    const cases: Array<Partial<AdminDataset["billing"]>> = [
      { subscription: { status: "none" } },
      { subscription: { ...pastDue } },
    ];
    for (const broken of cases) {
      const status = deriveSetupStatus(
        dataset({ billing: { ...completeBilling, ...broken } }),
      );
      expect(status.steps.find((s) => s.key === "billing")?.done).toBe(false);
    }
    const status = deriveSetupStatus(dataset({ billing: completeBilling }));
    expect(status.steps.find((s) => s.key === "billing")?.done).toBe(true);
  });

  it("does not require Stripe Connect for billing", () => {
    const status = deriveSetupStatus(
      dataset({ billing: { ...completeBilling, stripeConnected: false, stripeAccountId: null } }),
    );
    expect(status.steps.find((s) => s.key === "billing")?.done).toBe(true);
    expect(status.steps.find((s) => s.key === "sales")?.done).toBe(false);
  });

  it("counts seeded credit as a budget and a trial as a subscription", () => {
    const status = deriveSetupStatus(
      dataset({
        billing: {
          ...completeBilling,
          subscription: { ...pastDue, status: "trialing" },
          monthlySpendLimit: null,
          creditBalance: 500,
        },
      }),
    );
    expect(status.steps.find((s) => s.key === "billing")?.done).toBe(true);
  });

  it("keeps the manager step when the onboarding count is 0", () => {
    const status = deriveSetupStatus(
      withAnswers(MOCK_DATASET, { managerCount: 0 }),
    );
    expect(status.steps.map((s) => s.key)).toEqual([
      "billing",
      "sales",
      "brain",
      "accounts",
      "media",
      "campaign",
      "app",
      "managers",
      "creators",
      "scout",
    ]);
  });

  it("titles the creator step as first invite, not the onboarding count", () => {
    const status = deriveSetupStatus(
      withAnswers(dataset({ managers: [], creators: [] }), {
        managerCount: 2,
        creatorCount: 3,
      }),
    );
    expect(status.steps.find((s) => s.key === "creators")?.title).toBe(
      "Invite your first creator",
    );
  });

  it("marks the creator step done after the first creator, even if the onboarding count is higher", () => {
    const status = deriveSetupStatus(
      withAnswers(
        dataset({
          managers: [member({ id: "m1", role: "Campaign manager" })],
          creators: [member({ id: "c1" })],
        }),
        { managerCount: 3, creatorCount: 5 },
      ),
    );
    expect(status.steps.find((s) => s.key === "creators")?.done).toBe(true);
  });

  it("asks for one creator when the company is new to UGC", () => {
    const status = deriveSetupStatus(
      withAnswers(dataset({ managers: [], creators: [] }), {
        doesUgc: false,
        managerCount: 0,
        creatorCount: 0,
      }),
    );
    expect(status.steps).toHaveLength(10);
    expect(status.steps.find((s) => s.key === "creators")?.done).toBe(false);
  });

  it("completes and retires once every step is done", () => {
    const status = deriveSetupStatus(
      dataset({ brainDocs: filledDocs, billing: completeBilling, company: { ...MOCK_DATASET.company, logoPath: "c/logo.png" } }),
    );
    expect(status.doneCount).toBe(10);
    expect(status.remaining).toBe(0);
    expect(status.complete).toBe(true);
  });

  it("leaves the screenshots step open until the media library has something", () => {
    const status = deriveSetupStatus(
      dataset({ company: { ...MOCK_DATASET.company, mediaCount: 0 } }),
    );
    expect(status.steps.find((s) => s.key === "media")?.done).toBe(false);
    expect(status.complete).toBe(false);
  });

  it("keeps the accounts step open until what creators copy is all there", () => {
    const status = deriveSetupStatus(
      dataset({ company: { ...MOCK_DATASET.company, accountsReady: false } }),
    );
    expect(status.steps.find((s) => s.key === "accounts")?.done).toBe(false);
    expect(status.steps.find((s) => s.key === "campaign")?.done).toBe(true);
  });

  it("asks the company to confirm its brain before the account template", () => {
    const status = deriveSetupStatus(
      dataset({ company: { ...MOCK_DATASET.company, brainConfirmed: false } }),
    );
    const keys = status.steps.map((s) => s.key);
    expect(status.steps.find((s) => s.key === "brain")?.done).toBe(false);
    expect(keys.indexOf("brain")).toBe(keys.indexOf("accounts") - 1);
  });
});

describe("deriveSetupStatus when Noni runs the campaigns", () => {
  it("asks only for the plan, the connections and the app", () => {
    const status = deriveSetupStatus(withAnswers(dataset(), { runBy: "noni" }));
    expect(status.steps.map((s) => s.key)).toEqual(["billing", "sales", "app"]);
  });

  it("never asks for a campaign manager: the admin manages", () => {
    for (const runBy of ["me", "team"] as const) {
      const status = deriveSetupStatus(withAnswers(dataset({ managers: [] }), { runBy, doesUgc: false }));
      expect(status.steps.map((s) => s.key)).toEqual(["billing", "sales", "brain", "accounts", "media", "campaign", "app", "managers", "creators", "scout"]);
    }
  });

  it("links the creator step to the Team creators tab", () => {
    const status = deriveSetupStatus(dataset());
    expect(status.steps.find((s) => s.key === "creators")?.href).toBe("/admin/team?tab=creators");
  });
});
