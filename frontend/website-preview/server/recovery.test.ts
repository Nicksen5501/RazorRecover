import { describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import { formatCustomerEmail, formatCustomerName, mapFastAPICaseToFrontend, type FastAPICase } from "./fastapiClient";
import type { TrpcContext } from "./_core/context";

vi.mock("./fastapiClient", async () => {
  const actual = await vi.importActual<typeof import("./fastapiClient")>("./fastapiClient");
  return {
    ...actual,
    fetchFastAPIDashboardStats: vi.fn(async () => ({
      totalCases: 2,
      atRisk: 15000,
      recovered: 5000,
      recoveredCases: 1,
      failedCases: 1,
      totalAttempts: 2,
      averageAttempts: 1,
      recoveryRate: 50,
      activeCases: 1,
      declineReasons: [{ reason: "timeout", count: 1, amount: 15000 }],
      trend: [{ date: new Date("2026-09-03T12:00:00Z"), amount: 15000, status: "DETECTED" }],
    })),
    fetchFastAPICases: vi.fn(async () => [
      {
        id: 1,
        userId: 991,
        orderId: "order_001",
        paymentId: "pay_001",
        originalPayment: "pay_001",
        customerName: "Aarav Mehta",
        customerEmail: "aarav@example.com",
        amount: 15000,
        amountPaise: 1500000,
        currency: "INR",
        declineReason: "timeout",
        declineDetail: "Decline reason: timeout",
        recoverability: 80,
        status: "RECOMMENDED",
        attempts: 0,
        recommendedAction: "STANDARD_RECOVERY",
        failedAt: new Date("2026-09-03T12:00:00Z"),
        createdAt: new Date("2026-09-03T12:00:00Z"),
        updatedAt: new Date("2026-09-03T12:00:00Z"),
        recoveryLinkUrl: null,
      },
    ]),
    executeFastAPIRecoveryAction: vi.fn(async (caseId: number) => {
      if (caseId === 999999) throw new Error("Revenue case not found");
      return { success: true, status: "AWAITING_PAYMENT", payment_link: "https://rzp.io/i/mock", attempt_count: 1 };
    }),
    stopFastAPIRecovery: vi.fn(async (caseId: number) => {
      if (caseId === 999999) throw new Error("Revenue case not found");
      return { success: true, status: "STOPPED" };
    }),
    requestFastAPIManualReview: vi.fn(async (caseId: number) => {
      if (caseId === 999999) throw new Error("Revenue case not found");
      return { success: true, case_id: caseId, status: "APPROVAL_REQUIRED" };
    }),
    fetchFastAPIAuthProfile: vi.fn(async () => ({
      id: 991,
      username: "recovery_operator",
      email: "operator@example.com",
      role: "merchant",
      razorpay_account_id: "acc_TestMerchant991",
    })),
    linkFastAPIRazorpayAccount: vi.fn(async (razorpayAccountId: string) => ({
      success: true,
      user_id: 991,
      razorpay_account_id: razorpayAccountId,
    })),
    fetchFastAPIWebhooks: vi.fn(async () => ({
      events: [],
      health: { connected: true, lastEvent: null, lastSuccessfulEvent: null, failedEvents: 0, processingStatus: "0 live events recorded" },
    })),
  };
});

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createContext(authenticated = true): TrpcContext {
  const now = new Date();
  const user: AuthenticatedUser = {
    id: 991,
    openId: "recovery-test-user",
    email: "operator@example.com",
    name: "Recovery Operator",
    loginMethod: "test",
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  };
  return {
    user: authenticated ? user : null,
    authToken: authenticated ? "mock-token" : null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("recovery procedures", () => {
  it("rejects unauthenticated access to recovery metrics and cases", async () => {
    const caller = appRouter.createCaller(createContext(false));
    await expect(caller.recovery.metrics()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.recovery.cases()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("returns a stable metrics shape for an authenticated operator", async () => {
    const caller = appRouter.createCaller(createContext(true));
    const metrics = await caller.recovery.metrics();
    expect(metrics).toMatchObject({
      totalCases: expect.any(Number),
      atRisk: expect.any(Number),
      recovered: expect.any(Number),
      recoveryRate: expect.any(Number),
      activeCases: expect.any(Number),
    });
    expect(Array.isArray(metrics.declineReasons)).toBe(true);
    expect(Array.isArray(metrics.trend)).toBe(true);
  });

  it("supports typed queue filters without leaking unmatched cases", async () => {
    const caller = appRouter.createCaller(createContext(true));
    const cases = await caller.recovery.cases({ search: "no-match", status: "DETECTED" });
    expect(Array.isArray(cases)).toBe(true);
    expect(cases).toHaveLength(0);
  });

  it("rejects actions for a case outside the operator workspace", async () => {
    const caller = appRouter.createCaller(createContext(true));
    await expect(caller.recovery.executeAction({ caseId: 999999, actionType: "retry_payment" })).rejects.toThrow("Revenue case not found");
    await expect(caller.recovery.updateStatus({ caseId: 999999, status: "RECOVERED" })).rejects.toThrow("Revenue case not found");
  });

  it("maps case ownership and customer identity without hardcoded userId or fabricated emails", () => {
    const sample: FastAPICase = {
      id: 44,
      user_id: null,
      customer_id: "cust_RZ_991",
      order_id: "order_991",
      payment_id: "pay_991",
      original_payment_id: "pay_991",
      recovery_payment_id: null,
      recovery_link_id: null,
      recovery_link_url: null,
      recovered_amount: null,
      case_type: "PAYMENT_FAILURE",
      amount: 2499,
      failure_reason: "timeout",
      recovery_probability: 0.72,
      expected_recovery: 1799.28,
      recommended_action: "STANDARD_RECOVERY",
      recovery_strategy: "RECOVERY_PAYMENT_LINK",
      attempt_count: 1,
      max_attempts: 3,
      last_action_type: null,
      last_action_at: null,
      next_action_at: null,
      status: "RECOMMENDED",
      stop_reason: null,
      created_at: "2026-09-03T12:00:00Z",
      updated_at: "2026-09-03T12:00:00Z",
    };

    const mappedFromAuth = mapFastAPICaseToFrontend(sample, 42);
    expect(mappedFromAuth.userId).toBe(42);
    expect(mappedFromAuth.customerEmail).toBe("Email unavailable");
    expect(mappedFromAuth.customerName).toBe("cust_RZ_991");

    const mappedFromBackend = mapFastAPICaseToFrontend({ ...sample, user_id: 77, customer_id: "real.buyer@merchant.in" }, 42);
    expect(mappedFromBackend.userId).toBe(77);
    expect(mappedFromBackend.customerEmail).toBe("real.buyer@merchant.in");
    expect(mappedFromBackend.customerName).toBe("Real Buyer");

    expect(formatCustomerEmail(null)).toBe("Email unavailable");
    expect(formatCustomerEmail("cus_123")).toBe("Email unavailable");
    expect(formatCustomerName(null)).toBe("Unassigned customer");
  });

  it("rejects customers.detail with NOT_FOUND when no cases belong to that customer", async () => {
    const caller = appRouter.createCaller(createContext(true));
    await expect(caller.customers.detail({ customerId: "nonexistent@example.com" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("reports merchant Razorpay account binding status and routes manual review cleanly", async () => {
    const caller = appRouter.createCaller(createContext(true));
    const status = await caller.integrations.status();
    expect(status.accountConnection).toBe("CONNECTED");
    expect(status.razorpayAccountId).toBe("acc_TestMerchant991");
    expect(status.canSelfLink).toBe(false);

    const reviewRes = await caller.recovery.updateStatus({ caseId: 1, status: "APPROVAL_REQUIRED" });
    expect(reviewRes).toEqual({ success: true, status: "APPROVAL_REQUIRED" });

    const linked = await caller.integrations.linkRazorpayAccount({ razorpayAccountId: "acc_NewMerchant991" });
    expect(linked).toMatchObject({
      success: true,
      user_id: 991,
      razorpay_account_id: "acc_NewMerchant991",
    });
  });
});
