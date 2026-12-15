import { describe, expect, it } from "vitest";
import { searchCreators, sortCreators, type CreatorRow } from "./creators-shared";

const row = (id: string, over: Partial<CreatorRow>): CreatorRow => ({
  id, name: id, email: null, phone: null, photo: null, tiktok: null, instagram: null, location: null, country: null,
  birthYear: null, experience: null, foundVia: null, niches: [], stage: "signed_up", campaigns: [], hasSeat: false,
  signedUp: "2026-12-01T00:00:00Z", lastSignIn: null, ...over,
});
const rows = [
  row("b", { signedUp: "2026-12-03T00:00:00Z", location: "Doral, Florida", stage: "campaign" }),
  row("a", { signedUp: "2026-12-05T00:00:00Z", phone: "+13055550142", tiktok: "ava.films" }),
  row("c", { signedUp: "2026-12-04T00:00:00Z", location: "Austin, Texas", stage: "applied" }),
];
const ids = (r: CreatorRow[]) => r.map((x) => x.id).join("");

describe("creators list", () => {
  it("sorts by sign up date both ways", () => {
    expect(ids(sortCreators(rows, { key: "signedUp", desc: true }))).toBe("acb");
    expect(ids(sortCreators(rows, { key: "signedUp", desc: false }))).toBe("bca");
  });
  it("keeps people without a location last both ways", () => {
    expect(ids(sortCreators(rows, { key: "location", desc: false }))).toBe("cba");
    expect(ids(sortCreators(rows, { key: "location", desc: true }))).toBe("bca");
  });
  it("sorts by stage", () => {
    expect(ids(sortCreators(rows, { key: "stage", desc: true }))).toBe("bca");
  });
  it("finds by handle and phone", () => {
    expect(ids(searchCreators(rows, "@ava.f"))).toBe("a");
    expect(ids(searchCreators(rows, "(305) 555"))).toBe("a");
    expect(ids(searchCreators(rows, "texas"))).toBe("c");
  });
});
