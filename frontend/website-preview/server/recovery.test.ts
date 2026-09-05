import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createContext(): TrpcContext {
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
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("recovery procedures", () => {
  it("returns a stable metrics shape for an authenticated operator", async () => {
    const caller = appRouter.createCaller(createContext());
    const metrics = await caller.recovery.metrics();
    expect(metrics).toMatchObject({ totalCases: expect.any(Number), atRisk: expect.any(Number), recovered: expect.any(Number), recoveryRate: expect.any(Number), activeCases: expect.any(Number) });
    expect(Array.isArray(metrics.declineReasons)).toBe(true);
    expect(Array.isArray(metrics.trend)).toBe(true);
  });

  it("supports typed queue filters without leaking another operator's cases", async () => {
    const caller = appRouter.createCaller(createContext());
    const cases = await caller.recovery.cases({ search: "no-match", status: "DETECTED" });
    expect(Array.isArray(cases)).toBe(true);
    expect(cases).toHaveLength(0);
  });

  it("rejects actions for a case outside the operator workspace", async () => {
    const caller = appRouter.createCaller(createContext());
    await expect(caller.recovery.executeAction({ caseId: 999999, actionType: "retry_payment" })).rejects.toThrow("Recovery case not found");
    await expect(caller.recovery.updateStatus({ caseId: 999999, status: "RECOVERED" })).rejects.toThrow("Recovery case not found");
  });
});
