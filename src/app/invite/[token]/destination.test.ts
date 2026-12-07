import { describe, expect, it } from "vitest";

import { inviteDestination } from "./destination";

describe("inviteDestination", () => {
  it("sends an admin to the dashboard", () => {
    expect(inviteDestination("company_admin")).toBe("/admin");
  });

  it("sends a campaign manager to the manager dashboard", () => {
    expect(inviteDestination("campaign_manager")).toBe("/manager");
  });

  it("keeps creators and unknown seats in the app", () => {
    expect(inviteDestination("creator")).toBeNull();
    expect(inviteDestination(null)).toBeNull();
  });
});
