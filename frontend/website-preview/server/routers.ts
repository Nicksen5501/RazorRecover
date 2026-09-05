import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import {
  fetchFastAPICases,
  fetchFastAPICaseDetail,
  fetchFastAPIDashboardStats,
  executeFastAPIRecoveryAction,
  stopFastAPIRecovery,
  fetchFastAPIRecoveryQueue,
  fetchFastAPIAuditLogs,
  fetchFastAPIWebhooks
} from "./fastapiClient";
import { filterAuditLogs } from "./intelligence";

const actionSchema = z.enum(["send_reminder", "offer_payment_plan", "retry_payment", "route_to_support"]);
const statusSchema = z.enum([
  "DETECTED",
  "SCORING",
  "RECOMMENDED",
  "APPROVAL_REQUIRED",
  "ACTION_QUEUED",
  "ACTION_SENT",
  "AWAITING_PAYMENT",
  "RECOVERED",
  "STOPPED",
  "EXECUTION_FAILED",
  "EXPIRED"
]);

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  payments: router({
    list: protectedProcedure.input(z.object({
      search: z.string().optional(),
      status: z.enum(["successful", "failed", "pending", "refunded", "all"]).optional()
    }).optional()).query(async ({ input }) => {
      const cases = await fetchFastAPICases();
      const search = input?.search?.toLowerCase().trim();
      const statusFilter = input?.status && input.status !== "all" ? input.status : undefined;
      const rows = cases.map(c => {
        let mappedStatus: "successful" | "failed" | "pending" | "refunded" = "pending";
        if (c.status === "RECOVERED") {
            mappedStatus = "successful";
        } else if (["STOPPED", "EXECUTION_FAILED", "EXPIRED", "PAYMENT_FAILED"].includes(c.status)) {
            mappedStatus = "failed";
        }
        return {
          id: c.id,
          paymentId: c.paymentId,
          orderId: `order_${c.id}`,
          customerName: c.customerName,
          customerEmail: c.customerEmail,
          amount: c.amount,
          currency: "INR",
          method: "card",
          failureReason: c.declineReason,
          recoveryPayment: c.status === "RECOVERED" ? c.paymentId : null,
          status: mappedStatus,
          recoveryStatus: c.status,
          recoveryCaseId: c.id,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt
        };
      });
      return rows.filter(p => {
        const matchesSearch = !search || [p.paymentId, p.customerName, p.customerEmail].some(v => v?.toLowerCase().includes(search));
        const matchesStatus = !statusFilter || p.status === statusFilter;
        return matchesSearch && matchesStatus;
      });
    }),
    detail: protectedProcedure.input(z.object({ paymentId: z.number().int().positive() })).query(async ({ input }) => {
      const { caseItem, audit } = await fetchFastAPICaseDetail(input.paymentId);
      let mappedStatus: "successful" | "failed" | "pending" | "refunded" = "pending";
      if (caseItem.status === "RECOVERED") {
          mappedStatus = "successful";
      } else if (["STOPPED", "EXECUTION_FAILED", "EXPIRED", "PAYMENT_FAILED"].includes(caseItem.status)) {
          mappedStatus = "failed";
      }
      const payment = {
        id: caseItem.id,
        paymentId: caseItem.paymentId,
        orderId: `order_${caseItem.id}`,
        customerName: caseItem.customerName,
        customerEmail: caseItem.customerEmail,
        amount: caseItem.amount,
        currency: "INR",
        method: "card",
        failureReason: caseItem.declineReason,
        recoveryPayment: caseItem.status === "RECOVERED" ? caseItem.paymentId : null,
        status: mappedStatus,
        recoveryStatus: caseItem.status,
        recoveryCaseId: caseItem.id,
        createdAt: caseItem.createdAt,
        updatedAt: caseItem.updatedAt
      };
      return {
        payment,
        relatedCase: caseItem,
        audit,
        timeline: [
          { label: "Payment failed", createdAt: caseItem.createdAt, status: caseItem.status },
          ...(caseItem.updatedAt ? [{ label: "Recovery updated", createdAt: caseItem.updatedAt, status: caseItem.status }] : [])
        ]
      };
    }),
  }),

  customers: router({
    list: protectedProcedure.input(z.object({ search: z.string().optional() }).optional()).query(async ({ input }) => {
      const cases = await fetchFastAPICases();
      const search = input?.search?.trim().toLowerCase();
      const map = new Map<string, any>();
      for (const c of cases) {
        if (!map.has(c.customerEmail)) {
          map.set(c.customerEmail, {
            id: `cust_${c.id}`,
            name: c.customerName,
            email: c.customerEmail,
            totalFailed: 1,
            totalRecovered: c.status === "RECOVERED" ? c.amount : 0,
            casesCount: 1,
            lastFailedAt: c.failedAt
          });
        } else {
          const existing = map.get(c.customerEmail);
          existing.totalFailed += 1;
          if (c.status === "RECOVERED") existing.totalRecovered += c.amount;
          existing.casesCount += 1;
        }
      }
      const customers = Array.from(map.values());
      return search ? customers.filter(cust => `${cust.id} ${cust.name} ${cust.email}`.toLowerCase().includes(search)) : customers;
    }),
    detail: protectedProcedure.input(z.object({ customerId: z.string().min(1) })).query(async ({ input }) => {
      const cases = await fetchFastAPICases();
      const customerCases = cases.filter(c => `cust_${c.id}` === input.customerId || c.customerEmail.includes(input.customerId) || c.customerName.toLowerCase().includes(input.customerId.toLowerCase()));
      const first = customerCases[0] || cases[0];
      const { buildCustomerDetail } = await import("./intelligence");
      const summary = {
        id: input.customerId,
        name: first ? first.customerName : "Merchant Customer",
        email: first ? first.customerEmail : "customer@example.com",
        totalPayments: customerCases.length,
        failedPayments: customerCases.filter(c => c.status !== "RECOVERED").length,
        revenueAtRisk: customerCases.filter(c => c.status !== "RECOVERED").reduce((sum, c) => sum + c.amount, 0),
        revenueRecovered: customerCases.filter(c => c.status === "RECOVERED").reduce((sum, c) => sum + c.amount, 0),
        recoveryCases: customerCases.length,
        lastPayment: first ? first.createdAt : null,
        recoveryStatus: (first ? first.status : "NONE") as any,
        paymentIds: customerCases.map(c => c.id),
        caseIds: customerCases.map(c => c.id),
      };
      return buildCustomerDetail(summary as any, [], customerCases as any, []);
    }),
  }),

  queue: router({
    list: protectedProcedure.query(async () => fetchFastAPIRecoveryQueue()),
  }),

  intelligence: router({
    report: protectedProcedure.query(async () => {
      const cases = await fetchFastAPICases();
      const { buildIntelligenceReport } = await import("./intelligence");
      return buildIntelligenceReport([], cases as any);
    }),
  }),

  audit: router({
    list: protectedProcedure.input(z.object({
      caseId: z.string().optional(),
      actor: z.string().optional(),
      action: z.string().optional(),
      date: z.enum(["today", "week", "month"]).optional()
    }).optional()).query(async ({ input }) => {
      const logs = await fetchFastAPIAuditLogs();
      return filterAuditLogs(logs as any, input || {});
    }),
  }),

  integrations: router({
    status: protectedProcedure.query(async () => {
      const webhooks = await fetchFastAPIWebhooks();
      const connected = Boolean(webhooks?.health?.connected);
      return {
        provider: "Razorpay",
        accountConnection: "CONNECTED",
        apiConnection: "CONNECTED",
        webhookStatus: connected ? "CONNECTED" : "NOT_CONNECTED",
        lastWebhook: webhooks?.health?.lastEvent || null,
        environment: "live_postgresql_fastapi",
        credentialsExposed: false
      };
    }),
  }),

  webhooks: router({
    list: protectedProcedure.query(async () => fetchFastAPIWebhooks()),
  }),

  recovery: router({
    metrics: protectedProcedure.query(async () => fetchFastAPIDashboardStats()),

    cases: protectedProcedure.input(z.object({
      search: z.string().optional(),
      status: statusSchema.optional(),
      reason: z.string().optional()
    }).optional()).query(async ({ input }) => {
      const cases = await fetchFastAPICases();
      const search = input?.search?.toLowerCase().trim();
      return cases.filter(item => {
        const matchesSearch = !search || [item.customerName, item.customerEmail, item.paymentId, item.declineReason].some(v => v.toLowerCase().includes(search));
        const matchesStatus = !input?.status || item.status === input.status;
        const matchesReason = !input?.reason || item.declineReason === input.reason;
        return matchesSearch && matchesStatus && matchesReason;
      });
    }),

    detail: protectedProcedure.input(z.object({ caseId: z.number().int().positive() })).query(async ({ input }) => {
      return fetchFastAPICaseDetail(input.caseId);
    }),

    executeAction: protectedProcedure.input(z.object({
      caseId: z.number().int().positive(),
      actionType: actionSchema,
      note: z.string().max(500).optional()
    })).mutation(async ({ input }) => {
      const res = await executeFastAPIRecoveryAction(input.caseId, input.actionType);
      return {
        success: true,
        status: res.status || ("AWAITING_PAYMENT" as const),
        payment_link: res.payment_link || null,
        attempt_count: res.attempt_count || 1
      };
    }),

    stopRecovery: protectedProcedure.input(z.object({
      caseId: z.number().int().positive(),
      note: z.string().max(500).optional()
    })).mutation(async ({ input }) => {
      const res = await stopFastAPIRecovery(input.caseId);
      return { success: true, status: res.status || ("STOPPED" as const) };
    }),

    updateStatus: protectedProcedure.input(z.object({
      caseId: z.number().int().positive(),
      status: statusSchema
    })).mutation(async ({ input }) => {
      if (input.status === "STOPPED") {
        await stopFastAPIRecovery(input.caseId);
      } else {
        await executeFastAPIRecoveryAction(input.caseId, "retry_payment");
      }
      return { success: true, status: input.status };
    }),

    bulkUpdateStatus: protectedProcedure.input(z.object({
      caseIds: z.array(z.number().int().positive()).min(1).max(100),
      status: statusSchema
    })).mutation(async ({ input }) => {
      const updatedCaseIds: number[] = [];
      for (const id of input.caseIds) {
        try {
          if (input.status === "STOPPED") {
            await stopFastAPIRecovery(id);
          } else {
            await executeFastAPIRecoveryAction(id, "retry_payment");
          }
          updatedCaseIds.push(id);
        } catch (e) {
          console.error(`Bulk update error for case ${id}`, e);
        }
      }
      return { success: true, status: input.status, updatedCaseIds };
    }),

    seedDemo: protectedProcedure.mutation(async () => {
      const cases = await fetchFastAPICases();
      return { created: cases.length };
    }),
  }),
});

export type AppRouter = typeof appRouter;
