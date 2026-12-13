import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, RecoveryCase, auditEvents, dashboardMetricSnapshots, payments, recoveryActions, recoveryCases, users } from "../drizzle/schema";
import { buildCustomerDetail, buildCustomerSummaries, categorizeRecoveryQueue } from "./intelligence";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  values.lastSignedIn ??= new Date();
  if (!Object.keys(updateSet).length) updateSet.lastSignedIn = new Date();
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function saveMetricSnapshot(input: { userId: number; atRisk: number; recovered: number; activeCases: number; recoveryRate: number }) {
  const db = await getDb();
  if (!db) return;
  await db.insert(dashboardMetricSnapshots).values(input);
}

export async function listRecoveryCases(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(recoveryCases).where(eq(recoveryCases.userId, userId)).orderBy(desc(recoveryCases.recoverability), desc(recoveryCases.amount));
}

export async function getRecoveryCase(userId: number, caseId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(recoveryCases).where(and(eq(recoveryCases.userId, userId), eq(recoveryCases.id, caseId))).limit(1);
  return result[0];
}

export async function listAuditEvents(userId: number, caseId: number) {
  const db = await getDb();
  if (!db) return [];
  const result = await db.select({ event: auditEvents }).from(auditEvents).where(and(eq(auditEvents.userId, userId), eq(auditEvents.caseId, caseId))).orderBy(desc(auditEvents.createdAt));
  return result.map(({ event }) => event);
}

export async function listAllAuditEvents(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(auditEvents).where(eq(auditEvents.userId, userId)).orderBy(desc(auditEvents.createdAt));
}

export async function syncPaymentsFromRecoveryCases(userId: number) {
  const db = await getDb();
  if (!db) return;
  const cases = await listRecoveryCases(userId);
  for (const item of cases) {
    await db.insert(payments).values({
      userId,
      paymentId: item.paymentId,
      orderId: `order_${item.paymentId}`,
      customerName: item.customerName,
      customerEmail: item.customerEmail,
      amount: item.amount,
      currency: item.currency,
      method: "provider",
      status: "failed",
      failureReason: item.declineReason,
      recoveryCaseId: item.id,
      recoveryStatus: item.status,
      createdAt: item.failedAt,
    }).onDuplicateKeyUpdate({ set: { recoveryStatus: item.status, recoveryCaseId: item.id, updatedAt: new Date() } });
  }
}

export async function listPayments(userId: number) {
  const db = await getDb();
  if (!db) return [];
  await syncPaymentsFromRecoveryCases(userId);
  return db.select().from(payments).where(eq(payments.userId, userId)).orderBy(desc(payments.createdAt));
}

export async function getPayment(userId: number, paymentId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(payments).where(and(eq(payments.userId, userId), eq(payments.id, paymentId))).limit(1);
  return result[0];
}

export async function insertRecoveryAction(input: { caseId: number; userId: number; actionType: string; outcome: string; note?: string; actor?: string; reason?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.insert(recoveryActions).values({
    caseId: input.caseId,
    userId: input.userId,
    actionType: input.actionType,
    outcome: input.outcome,
    note: input.note,
  });
  await db.insert(auditEvents).values({
    caseId: input.caseId,
    userId: input.userId,
    actor: input.actor || "System",
    eventType: "recovery_action",
    message: `${input.actionType} executed`,
    reason: input.reason || input.note || null,
    outcome: input.outcome,
    metadata: JSON.stringify({ actionType: input.actionType, note: input.note || null }),
  });
}

export async function updateRecoveryCaseStatus(userId: number, caseId: number, status: RecoveryCase["status"], incrementAttempts = false, actor = "System", reason?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.update(recoveryCases).set({ status, ...(incrementAttempts ? { attempts: sql`${recoveryCases.attempts} + 1` } : {}) }).where(and(eq(recoveryCases.id, caseId), eq(recoveryCases.userId, userId)));
  await db.insert(auditEvents).values({ caseId, userId, actor, eventType: "status_change", message: `Case status changed to ${status.replaceAll("_", " ")}`, reason: reason || null, outcome: status, metadata: JSON.stringify({ status }) });
}

export async function bulkUpdateRecoveryCaseStatus(userId: number, caseIds: number[], status: RecoveryCase["status"], actor = "System", reason?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const matched = await db.select({ id: recoveryCases.id }).from(recoveryCases).where(and(eq(recoveryCases.userId, userId), inArray(recoveryCases.id, caseIds)));
  if (!matched.length) return [];
  const matchedIds = matched.map(item => item.id);
  await db.update(recoveryCases).set({ status }).where(and(eq(recoveryCases.userId, userId), inArray(recoveryCases.id, matchedIds)));
  await db.insert(auditEvents).values(matchedIds.map(caseId => ({ caseId, userId, actor, eventType: "bulk_status_change", message: `Case status changed to ${status.replaceAll("_", " ")}`, reason: reason || null, outcome: status, metadata: JSON.stringify({ status, bulk: true }) })));
  return matchedIds;
}


export async function getCustomerWorkspace(userId: number) {
  const [cases, payments] = await Promise.all([listRecoveryCases(userId), listPayments(userId)]);
  return { cases, payments, customers: buildCustomerSummaries(payments, cases) };
}

export async function getCustomerDetailWorkspace(userId: number, customerId: string) {
  const workspace = await getCustomerWorkspace(userId);
  const summary = workspace.customers.find(customer => customer.id === customerId);
  if (!summary) return undefined;
  const auditEventsByCase = await Promise.all(summary.caseIds.map(caseId => listAuditEvents(userId, caseId)));
  return buildCustomerDetail(summary, workspace.payments, workspace.cases, auditEventsByCase.flat());
}

export async function getRecoveryQueueWorkspace(userId: number) {
  const cases = await listRecoveryCases(userId);
  return categorizeRecoveryQueue(cases);
}

export async function getIntelligenceWorkspace(userId: number) {
  const [cases, payments] = await Promise.all([listRecoveryCases(userId), listPayments(userId)]);
  const { buildIntelligenceReport } = await import("./intelligence");
  return buildIntelligenceReport(payments, cases);
}

export async function getAuditLogWorkspace(userId: number, actorName = "System") {
  const [events, cases] = await Promise.all([listAllAuditEvents(userId), listRecoveryCases(userId)]);
  const { buildAuditLogRows } = await import("./intelligence");
  return buildAuditLogRows(events, cases, actorName);
}
