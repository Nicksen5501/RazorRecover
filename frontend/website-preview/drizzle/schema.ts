import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const recoveryCases = mysqlTable("recovery_cases", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  paymentId: varchar("paymentId", { length: 64 }).notNull().unique(),
  originalPayment: varchar("originalPayment", { length: 64 }).notNull().default(""),
  customerName: varchar("customerName", { length: 128 }).notNull(),
  customerEmail: varchar("customerEmail", { length: 320 }).notNull(),
  amount: int("amount").notNull(),
  currency: varchar("currency", { length: 8 }).default("INR").notNull(),
  declineReason: varchar("declineReason", { length: 64 }).notNull(),
  declineDetail: text("declineDetail"),
  recoverability: int("recoverability").notNull(),
  status: mysqlEnum("status", ["DETECTED", "SCORING", "RECOMMENDED", "APPROVAL_REQUIRED", "ACTION_QUEUED", "ACTION_SENT", "AWAITING_PAYMENT", "RECOVERED", "STOPPED", "EXECUTION_FAILED", "EXPIRED"]).default("DETECTED").notNull(),
  attempts: int("attempts").default(0).notNull(),
  recommendedAction: varchar("recommendedAction", { length: 128 }).notNull(),
  metadata: text("metadata"),
  failedAt: timestamp("failedAt").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const recoveryActions = mysqlTable("recovery_actions", {
  id: int("id").autoincrement().primaryKey(),
  caseId: int("caseId").notNull(),
  userId: int("userId").notNull(),
  actionType: varchar("actionType", { length: 64 }).notNull(),
  outcome: varchar("outcome", { length: 64 }).notNull(),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const payments = mysqlTable("payments", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  paymentId: varchar("paymentId", { length: 64 }).notNull().unique(),
  orderId: varchar("orderId", { length: 64 }).notNull(),
  customerName: varchar("customerName", { length: 128 }).notNull(),
  customerEmail: varchar("customerEmail", { length: 320 }).notNull(),
  amount: int("amount").notNull(),
  currency: varchar("currency", { length: 8 }).default("INR").notNull(),
  method: varchar("method", { length: 64 }).notNull(),
  status: mysqlEnum("status", ["successful", "failed", "pending", "refunded"]).default("failed").notNull(),
  failureReason: varchar("failureReason", { length: 128 }),
  recoveryCaseId: int("recoveryCaseId"),
  recoveryStatus: varchar("recoveryStatus", { length: 64 }),
  recoveryPayment: varchar("recoveryPayment", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const dashboardMetricSnapshots = mysqlTable("dashboard_metric_snapshots", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  atRisk: int("atRisk").notNull(),
  recovered: int("recovered").notNull(),
  activeCases: int("activeCases").notNull(),
  recoveryRate: int("recoveryRate").notNull(),
  capturedAt: timestamp("capturedAt").defaultNow().notNull(),
});

export const auditEvents = mysqlTable("audit_events", {
  id: int("id").autoincrement().primaryKey(),
  caseId: int("caseId").notNull(),
  userId: int("userId").notNull(),
  actor: varchar("actor", { length: 128 }).default("System").notNull(),
  eventType: varchar("eventType", { length: 64 }).notNull(),
  message: text("message").notNull(),
  reason: text("reason"),
  outcome: varchar("outcome", { length: 64 }),
  metadata: text("metadata"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Payment = typeof payments.$inferSelect;
export type InsertPayment = typeof payments.$inferInsert;
export type RecoveryCase = typeof recoveryCases.$inferSelect;
export type InsertRecoveryCase = typeof recoveryCases.$inferInsert;
export type RecoveryAction = typeof recoveryActions.$inferSelect;
export type AuditEvent = typeof auditEvents.$inferSelect;
