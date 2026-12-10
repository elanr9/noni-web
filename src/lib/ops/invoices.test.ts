import { describe, expect, it } from "vitest";

import { feeFor, invoiceFor, isLow, monthKey, shareLeft, shiftMonth } from "./invoices";

describe("creator budget invoice", () => {
  it("is the whole budget on an empty balance", () => {
    expect(invoiceFor(200000, 0, 0)).toBe(200000);
  });
  it("fills the balance back up to the budget", () => {
    expect(invoiceFor(200000, 24000, 0)).toBe(176000);
  });
  it("sends nothing when the balance covers the budget", () => {
    expect(invoiceFor(100000, 130000, 0)).toBe(0);
  });
  it("does not bill an unpaid invoice twice", () => {
    expect(invoiceFor(500000, 0, 100000)).toBe(400000);
    expect(invoiceFor(500000, 0, 500000)).toBe(0);
  });
  it("adds a 3% processing fee", () => {
    expect(feeFor(100000, false)).toBe(3000);
    expect(feeFor(17600, false)).toBe(528);
  });
  it("charges no fee on a first deposit", () => {
    expect(feeFor(100000, true)).toBe(0);
    expect(feeFor(0, false)).toBe(0);
  });
  it("steps months across a year", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
  it("reads the month in New York", () => {
    expect(monthKey(new Date("2026-12-01T01:39:00Z"))).toBe("2026-11");
    expect(monthKey(new Date("2026-12-01T05:00:00Z"))).toBe("2026-12");
  });
  it("is low at a quarter of the budget or less", () => {
    expect(isLow(100000, 25000)).toBe(true);
    expect(isLow(100000, 25100)).toBe(false);
    expect(isLow(100000, 0)).toBe(true);
    expect(isLow(0, 0)).toBe(false);
    expect(shareLeft(100000, 150000)).toBe(1);
  });
});
