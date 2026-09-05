import { describe, expect, it } from "vitest";
import { filterRevenueCases, LIFECYCLE_STATUSES, type RevenueCase } from "./RevenueCasesPage";

const baseCase: RevenueCase = {
  id: "RC-10001",
  backendId: 10001,
  customer: "Aarav Mehta",
  email: "aarav@example.com",
  originalPayment: "pay_001",
  amount: 42000,
  failureReason: "Insufficient funds",
  recoveryProbability: 84,
  expectedRecovery: 35280,
  recommendedAction: "Retry payment",
  status: "DETECTED",
  attempts: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const filters = (overrides: Partial<Parameters<typeof filterRevenueCases>[1]> = {}) => ({
  status: "",
  amount: "",
  probability: "",
  failureReason: "",
  date: "",
  recommendedAction: "",
  search: "",
  ...overrides,
});

describe("Revenue Cases filters", () => {
  it("supports the complete lifecycle status vocabulary", () => {
    expect(LIFECYCLE_STATUSES).toHaveLength(11);
    expect(LIFECYCLE_STATUSES).toContain("APPROVAL_REQUIRED");
    expect(LIFECYCLE_STATUSES).toContain("EXECUTION_FAILED");
    expect(LIFECYCLE_STATUSES).toContain("EXPIRED");
  });

  it("filters by status, probability, amount, and recommended action", () => {
    const rows = [
      baseCase,
      { ...baseCase, id: "RC-10002", amount: 18000, recoveryProbability: 46, recommendedAction: "Stop recovery", status: "STOPPED" as const },
    ];

    expect(filterRevenueCases(rows, filters({ status: "STOPPED" }))).toHaveLength(1);
    expect(filterRevenueCases(rows, filters({ probability: "high" }))).toHaveLength(1);
    expect(filterRevenueCases(rows, filters({ amount: "under-25" }))).toHaveLength(1);
    expect(filterRevenueCases(rows, filters({ recommendedAction: "Retry payment" }))).toHaveLength(1);
  });

  it("filters against explicit UTC day boundaries", () => {
    const referenceDate = new Date("2026-09-03T23:30:00.000Z");
    const insideUtcDay = { ...baseCase, createdAt: new Date("2026-09-03T00:00:00.000Z") };
    const outsideUtcDay = { ...baseCase, id: "RC-10002", backendId: 10002, createdAt: new Date("2026-09-02T23:59:59.999Z") };
    expect(filterRevenueCases([insideUtcDay, outsideUtcDay], filters({ date: "today" }), referenceDate)).toHaveLength(1);
  });

  it("filters against the UTC-backed month boundary", () => {
    const referenceDate = new Date("2026-09-03T23:30:00.000Z");
    const recent = { ...baseCase, createdAt: new Date("2026-08-05T00:00:00.000Z") };
    const old = { ...baseCase, id: "RC-10002", backendId: 10002, createdAt: new Date("2026-08-04T23:59:59.999Z") };
    expect(filterRevenueCases([recent, old], filters({ date: "month" }), referenceDate)).toHaveLength(1);
  });

  it("matches a case by customer, payment ID, and failure reason search", () => {
    expect(filterRevenueCases([baseCase], filters({ search: "pay_001" }))).toHaveLength(1);
    expect(filterRevenueCases([baseCase], filters({ search: "insufficient" }))).toHaveLength(1);
    expect(filterRevenueCases([baseCase], filters({ search: "unknown" }))).toHaveLength(0);
  });
});
