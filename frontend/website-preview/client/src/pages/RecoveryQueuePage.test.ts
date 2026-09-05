import { describe, expect, it } from "vitest";
import { actionFor, buildQueueActionPayload, type QueueCase } from "./RecoveryQueuePage";

const item: QueueCase = {
  id: 42,
  customerName: "Aarav Mehta",
  amount: 125000,
  recoverability: 88,
  recommendedAction: "Retry payment",
  attempts: 1,
  status: "ACTION_QUEUED",
  createdAt: new Date("2026-09-03T12:00:00.000Z"),
  paymentId: "pay_001",
};

describe("recovery queue action contracts", () => {
  it("maps recommendations to the correct execution action", () => {
    expect(actionFor("Retry payment")).toBe("retry_payment");
    expect(actionFor("Send a gentle reminder")).toBe("send_reminder");
    expect(actionFor("Offer payment plan")).toBe("offer_payment_plan");
    expect(actionFor("Route to support for manual review")).toBe("route_to_support");
  });

  it("builds view, execute, manual-review, and stop payloads", () => {
    expect(buildQueueActionPayload("view", item)).toEqual({ kind: "view", href: "/app/revenue-cases/42" });
    expect(buildQueueActionPayload("execute", item)).toEqual({ kind: "execute", input: { caseId: 42, actionType: "retry_payment" } });
    expect(buildQueueActionPayload("manual-review", item)).toEqual({ kind: "manual-review", input: { caseId: 42, status: "APPROVAL_REQUIRED" } });
    expect(buildQueueActionPayload("stop", item)).toEqual({ kind: "stop", input: { caseId: 42 } });
  });
});
