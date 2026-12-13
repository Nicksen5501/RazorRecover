import { describe, expect, it } from "vitest";
import type { AuditEvent, Payment, RecoveryCase } from "../drizzle/schema";
import { buildCustomerDetail, buildCustomerSummaries, buildAuditLogRows, buildIntelligenceReport, categorizeRecoveryCase, categorizeRecoveryQueue, filterAuditLogs } from "./intelligence";

const date = new Date("2026-09-03T12:00:00.000Z");
const payment = (overrides: Partial<Payment> = {}): Payment => ({
  id: 1,
  userId: 7,
  paymentId: "pay_001",
  orderId: "order_001",
  customerName: "Aarav Mehta",
  customerEmail: "aarav@example.com",
  amount: 125000,
  currency: "INR",
  method: "provider",
  status: "failed",
  failureReason: "insufficient_funds",
  recoveryCaseId: 11,
  recoveryStatus: "ACTION_QUEUED",
  recoveryPayment: null,
  createdAt: date,
  updatedAt: date,
  ...overrides,
});
const recoveryCase = (overrides: Partial<RecoveryCase> = {}): RecoveryCase => ({
  id: 11,
  userId: 7,
  paymentId: "pay_001",
  originalPayment: "pay_001",
  customerName: "Aarav Mehta",
  customerEmail: "aarav@example.com",
  amount: 125000,
  currency: "INR",
  declineReason: "insufficient_funds",
  declineDetail: "Balance expected soon.",
  recoverability: 88,
  status: "ACTION_QUEUED",
  attempts: 1,
  recommendedAction: "Retry payment",
  metadata: null,
  failedAt: date,
  updatedAt: date,
  createdAt: date,
  ...overrides,
});

describe("customer intelligence", () => {
  it("aggregates payment and case risk by customer", () => {
    const [customer] = buildCustomerSummaries([payment()], [recoveryCase()]);
    expect(customer).toMatchObject({ totalPayments: 1, failedPayments: 1, revenueAtRisk: 125000, recoveryCases: 1, recoveryStatus: "ACTION_QUEUED" });
    expect(customer.id).toMatch(/^CUS-[A-F0-9]{8}$/);
  });

  it("builds a customer detail payload with histories and totals", () => {
    const [summary] = buildCustomerSummaries([payment()], [recoveryCase()]);
    const audit: AuditEvent[] = [{ id: 3, caseId: 11, userId: 7, eventType: "status_change", message: "Case queued", outcome: "ACTION_QUEUED", createdAt: date }];
    const detail = buildCustomerDetail(summary, [payment()], [recoveryCase()], audit);
    expect(detail.failedPaymentsHistory).toHaveLength(1);
    expect(detail.revenueCases).toHaveLength(1);
    expect(detail.recoveryHistory).toEqual(audit);
    expect(detail.timeline.length).toBe(3);
    expect(detail.outstandingRisk).toBe(125000);
  });
});

describe("intelligence report", () => {
  it("breaks failures into requested dimensions and explains opportunities", () => {
    const cases = [recoveryCase({ id: 11, recoverability: 92, amount: 125000 }), recoveryCase({ id: 12, paymentId: "pay_002", customerName: "Mira Shah", customerEmail: "mira@example.com", declineReason: "expired_card", recommendedAction: "Send reminder", recoverability: 54, amount: 42000 })];
    const payments = [payment(), payment({ id: 2, paymentId: "pay_002", customerName: "Mira Shah", customerEmail: "mira@example.com", amount: 42000, failureReason: "expired_card" })];
    const report = buildIntelligenceReport(payments, cases, new Date("2026-09-03T12:00:00.000Z"));
    expect(report.failureIntelligence.byReason.map(bucket => bucket.label)).toEqual(expect.arrayContaining(["insufficient_funds", "expired_card"]));
    expect(report.failureIntelligence.byPaymentMethod[0]?.label).toBe("provider");
    expect(report.recoveryIntelligence.highIntent).toHaveLength(1);
    expect(report.recoveryIntelligence.lowIntent).toHaveLength(1);
    expect(report.decisionEngine.flow.map(step => step.label)).toEqual(["Payment", "Failure", "Score", "Decision", "Recommended action", "Recovery"]);
    expect(report.decisionEngine.explanations[0]?.explanation).toContain("recovery probability");
  });
});

describe("audit logs", () => {
  it("builds trace rows with actor, reason, and structured metadata", () => {
    const event = { id: 5, caseId: 11, userId: 7, eventType: "recovery_action", message: "retry_payment executed", outcome: "queued", metadata: JSON.stringify({ actionType: "retry_payment", attempt: 2 }), createdAt: date } as AuditEvent;
    const [row] = buildAuditLogRows([event], [recoveryCase()], "Recovery Operator");
    expect(row).toMatchObject({ id: 5, caseId: "RC-00011", actor: "Recovery Operator", action: "retry_payment executed", reason: "insufficient funds" });
    expect(row.metadata).toEqual({ actionType: "retry_payment", attempt: 2 });
  });

  it("preserves persisted actor identity and explicit justification reasons", () => {
    const event = {
      id: 7,
      caseId: 11,
      userId: 7,
      actor: "MERCHANT:alice",
      eventType: "recovery_action",
      message: "retry_payment executed",
      reason: "Customer confirmed funds available",
      outcome: "AWAITING_PAYMENT",
      metadata: JSON.stringify({ actionType: "retry_payment", note: "Customer confirmed funds available" }),
      createdAt: date,
    } as AuditEvent;
    const [row] = buildAuditLogRows([event], [recoveryCase()], "CurrentViewer");
    expect(row.actor).toBe("MERCHANT:alice");
    expect(row.reason).toBe("Customer confirmed funds available");
    expect(filterAuditLogs([row], { caseId: "RC-00011", actor: "MERCHANT:alice", action: "retry_payment executed" })).toHaveLength(1);
    expect(filterAuditLogs([row], { actor: "OTHER_ACTOR" })).toHaveLength(0);
  });

  it("filters audit rows on an explicit UTC day boundary", () => {
    const event = { id: 5, caseId: "RC-00011", caseNumericId: 11, actor: "Recovery Operator", action: "retry_payment executed", reason: "Insufficient funds", timestamp: new Date("2026-09-03T00:00:00.000Z"), metadata: {} };
    const oldEvent = { ...event, id: 6, timestamp: new Date("2026-09-02T23:59:59.999Z") };
    expect(filterAuditLogs([event, oldEvent], { date: "today" }, new Date("2026-09-03T23:30:00.000Z"))).toHaveLength(1);
  });
});

describe("recovery queue", () => {
  it("places cases into the correct operational categories", () => {
    expect(categorizeRecoveryCase(recoveryCase({ amount: 80000, recoverability: 92 }))).toBe("high-priority");
    expect(categorizeRecoveryCase(recoveryCase({ status: "APPROVAL_REQUIRED" }))).toBe("manual-review");
    expect(categorizeRecoveryCase(recoveryCase({ status: "AWAITING_PAYMENT" }))).toBe("waiting");
    expect(categorizeRecoveryCase(recoveryCase({ status: "STOPPED" }))).toBe("stopped");
    expect(categorizeRecoveryCase(recoveryCase({ amount: 22000, recoverability: 55 }))).toBe("standard");
    expect(categorizeRecoveryCase(recoveryCase({ status: "RECOVERED" }))).toBeNull();
  });

  it("returns all five queue lanes in stable order", () => {
    const categories = categorizeRecoveryQueue([recoveryCase(), recoveryCase({ id: 12, status: "AWAITING_PAYMENT" })]);
    expect(categories.map(category => category.key)).toEqual(["high-priority", "standard", "manual-review", "waiting", "stopped"]);
    expect(categories.find(category => category.key === "waiting")?.cases).toHaveLength(1);
  });
});
