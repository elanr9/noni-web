import { describe, expect, it } from "vitest";

import { parseDeepLink, webRouteForDeepLink } from "./deep-link";
import { compactViews, flagReason, flagSpan, toViewFlags } from "./view-flags";

describe("view flags", () => {
  it("shortens counts", () => {
    expect(compactViews(950)).toBe("950");
    expect(compactViews(5400)).toBe("5.4k");
    expect(compactViews(12400)).toBe("12k");
    expect(compactViews(2_000_000)).toBe("2m");
  });

  it("names the window", () => {
    expect(flagSpan(1)).toBe("1 hour");
    expect(flagSpan(30)).toBe("30 hours");
    expect(flagSpan(72)).toBe("3 days");
  });

  it("gives a reason only when the numbers do not", () => {
    expect(flagReason({ reason: "no_engagement", usual_views: null })).toBeNull();
    expect(flagReason({ reason: "far_above_usual", usual_views: 375 })).toBe("Usual post gets 375");
  });

  it("reads counts that arrive as strings", () => {
    const [f] = toViewFlags([{ id: "a", gained: "12400", engaged: "4", usual_views: null }]);
    expect(f.gained).toBe(12400);
    expect(f.engaged).toBe(4);
  });

  it("routes the push link", () => {
    const company = "11111111-1111-4111-8111-111111111111";
    const flag = "22222222-2222-4222-8222-222222222222";
    const link = parseDeepLink(`noni://manager/${company}/views/${flag}`);
    expect(link && webRouteForDeepLink(link)).toBe(`/manager?views=${flag}`);
  });
});
