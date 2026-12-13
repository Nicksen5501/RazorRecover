import { describe, expect, it, vi } from "vitest";
import { buildPaymentDetail, filterPayments, appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import type { AuditEvent, Payment, RecoveryCase } from "../drizzle/schema";

vi.mock("./fastapiClient", async () => {
  const actual = await vi.importActual<typeof import("./fastapiClient")>("./fastapiClient");
  return {
    ...actual,
    fetchFastAPICases: vi.fn(async () => [
      {
        id: 1,
        userId: 1,
        orderId: "order_RZ1842",
        paymentId: "pay_RZ1842",
        originalPayment: "pay_RZ1842",
        customerName: "Aarav Mehta",
        customerEmail: "aarav@northstar.studio",
        amount: 1249,
        amountPaise: 124900,
        currency: "INR",
        declineReason: "insufficient_funds",
        declineDetail: "Balance expected within 48 hours.",
        recoverability: 92,
        status: "STOPPED",
        attempts: 1,
        recommendedAction: "Retry in 48 hours",
        failedAt: new Date("2026-09-03T07:00:00.000Z"),
        createdAt: new Date("2026-09-03T07:00:00.000Z"),
        updatedAt: new Date("2026-09-03T07:00:00.000Z"),
        recoveryLinkUrl: null,
      },
    ]),
  };
});

const context = (user?: TrpcContext["user"]): TrpcContext => ({
  user: user ?? null,
  authToken: user ? "mock-token" : null,
  req: { protocol: "https", headers: {} } as TrpcContext["req"],
  res: {} as TrpcContext["res"],
});

const date = new Date("2026-09-03T07:00:00.000Z");
const payment = (overrides: Partial<Payment> = {}): Payment => ({
  id: 1,
  userId: 7,
  paymentId: "pay_RZ1842",
  orderId: "order_pay_RZ1842",
  customerName: "Aarav Mehta",
  customerEmail: "aarav@northstar.studio",
  amount: 124900,
  currency: "INR",
  method: "provider",
  status: "failed",
  failureReason: "insufficient_funds",
  recoveryCaseId: 11,
  recoveryStatus: "in_progress",
  recoveryPayment: null,
  createdAt: date,
  updatedAt: date,
  ...overrides,
});

describe("payments procedures", () => {
  it("requires authentication for payment lists", async () => {
    const caller = appRouter.createCaller(context());
    await expect(caller.payments.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("returns a typed payment collection for authenticated filters", async () => {
    const caller = appRouter.createCaller(context({ id: 1, openId: "test", name: "Test", email: "test@example.com", loginMethod: "test", role: "user", createdAt: date, updatedAt: date, lastSignedIn: date }));
    const result = await caller.payments.list({ search: "pay_", status: "failed" });
    expect(Array.isArray(result)).toBe(true);
  });

  it("rejects invalid payment detail ids", async () => {
    const caller = appRouter.createCaller(context({ id: 1, openId: "test", name: "Test", email: "test@example.com", loginMethod: "test", role: "user", createdAt: date, updatedAt: date, lastSignedIn: date }));
    await expect(caller.payments.detail({ paymentId: 0 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("searches across payment ID, order ID, customer name, and email", () => {
    const rows = [payment(), payment({ id: 2, paymentId: "pay_RZ2000", orderId: "order_2000", customerName: "Mira Shah", customerEmail: "mira@ateliermira.com", status: "successful", failureReason: null })];
    expect(filterPayments(rows, { search: "order_2000" })).toHaveLength(1);
    expect(filterPayments(rows, { search: "mira@ateliermira.com" })).toHaveLength(1);
    expect(filterPayments(rows, { search: "successful", status: "successful" })).toHaveLength(0);
    expect(filterPayments(rows, { status: "successful" })[0]?.paymentId).toBe("pay_RZ2000");
  });

  it("builds a detail payload with timeline, related case, and audit events", () => {
    const relatedCase: RecoveryCase = {
      id: 11,
      userId: 7,
      paymentId: "pay_RZ1842",
      originalPayment: "pay_RZ1842",
      customerName: "Aarav Mehta",
      customerEmail: "aarav@northstar.studio",
      amount: 124900,
      currency: "INR",
      declineReason: "insufficient_funds",
      declineDetail: "Balance expected within 48 hours.",
      recoverability: 92,
      status: "ACTION_QUEUED",
      attempts: 1,
      recommendedAction: "Retry in 48 hours",
      metadata: null,
      failedAt: date,
      updatedAt: date,
      createdAt: date,
    };
    const audit: AuditEvent[] = [{ id: 22, caseId: 11, userId: 7, eventType: "status_change", message: "Case status changed", outcome: "ACTION_QUEUED", createdAt: date }];
    const detail = buildPaymentDetail(payment(), relatedCase, audit);
    expect(detail.relatedCase?.id).toBe(11);
    expect(detail.audit).toEqual(audit);
    expect(detail.timeline).toHaveLength(2);
    expect(detail.timeline[0]?.label).toBe("Payment created");
  });
});
