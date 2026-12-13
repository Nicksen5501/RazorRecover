import { createHash } from "node:crypto";
import type { AuditEvent, Payment, RecoveryCase } from "../drizzle/schema";

export const CUSTOMER_STATUS_ORDER = [
  "EXECUTION_FAILED",
  "APPROVAL_REQUIRED",
  "AWAITING_PAYMENT",
  "ACTION_SENT",
  "ACTION_QUEUED",
  "RECOMMENDED",
  "SCORING",
  "DETECTED",
  "RECOVERED",
  "STOPPED",
  "EXPIRED",
] as const;

export type CustomerLifecycleStatus = RecoveryCase["status"];
export type QueueCategoryKey = "high-priority" | "standard" | "manual-review" | "waiting" | "stopped";

export type CustomerSummary = {
  id: string;
  name: string;
  email: string;
  totalPayments: number;
  failedPayments: number;
  revenueAtRisk: number;
  revenueRecovered: number;
  recoveryCases: number;
  lastPayment: Date | null;
  recoveryStatus: CustomerLifecycleStatus | "NONE";
  paymentIds: number[];
  caseIds: number[];
};

export type CustomerDetail = CustomerSummary & {
  payments: Payment[];
  failedPaymentsHistory: Payment[];
  revenueCases: RecoveryCase[];
  recoveryHistory: AuditEvent[];
  timeline: Array<{ id: string; type: "payment" | "case" | "recovery"; label: string; date: Date; amount?: number; status?: string }>;
  totalRecovered: number;
  outstandingRisk: number;
};

export type QueueCategory = {
  key: QueueCategoryKey;
  label: string;
  description: string;
  cases: RecoveryCase[];
};

const normalize = (value: string | null | undefined) => (value || "").trim().toLowerCase();
const customerKey = (email: string, name: string) => normalize(email) || normalize(name) || "unknown-customer";
const customerId = (email: string, name: string) => `CUS-${createHash("sha1").update(customerKey(email, name)).digest("hex").slice(0, 8).toUpperCase()}`;
const isClosed = (status: RecoveryCase["status"]) => ["RECOVERED", "STOPPED", "EXPIRED"].includes(status);

function statusForCases(cases: RecoveryCase[]): CustomerLifecycleStatus | "NONE" {
  if (!cases.length) return "NONE";
  return [...cases].sort((left, right) => CUSTOMER_STATUS_ORDER.indexOf(left.status) - CUSTOMER_STATUS_ORDER.indexOf(right.status))[0]?.status || "NONE";
}

export function buildCustomerSummaries(payments: Payment[], cases: RecoveryCase[]): CustomerSummary[] {
  const customers = new Map<string, CustomerSummary>();
  const ensure = (email: string, name: string) => {
    const key = customerKey(email, name);
    const existing = customers.get(key);
    if (existing) return existing;
    const summary: CustomerSummary = { id: customerId(email, name), name: name || "Unknown customer", email: email || "Email unavailable", totalPayments: 0, failedPayments: 0, revenueAtRisk: 0, revenueRecovered: 0, recoveryCases: 0, lastPayment: null, recoveryStatus: "NONE", paymentIds: [], caseIds: [] };
    customers.set(key, summary);
    return summary;
  };

  for (const payment of payments) {
    const summary = ensure(payment.customerEmail, payment.customerName);
    summary.totalPayments += 1;
    summary.paymentIds.push(payment.id);
    if (payment.status === "failed") summary.failedPayments += 1;
    if (!summary.lastPayment || payment.createdAt > summary.lastPayment) summary.lastPayment = payment.createdAt;
    if (payment.status === "successful" && !payment.recoveryCaseId) summary.revenueRecovered += payment.amount;
    if (payment.status === "failed" && !payment.recoveryCaseId) summary.revenueAtRisk += payment.amount;
  }

  for (const recoveryCase of cases) {
    const summary = ensure(recoveryCase.customerEmail, recoveryCase.customerName);
    summary.recoveryCases += 1;
    summary.caseIds.push(recoveryCase.id);
    if (recoveryCase.status === "RECOVERED") summary.revenueRecovered += recoveryCase.amount;
    if (!isClosed(recoveryCase.status)) summary.revenueAtRisk += recoveryCase.amount;
    if (!summary.lastPayment || recoveryCase.failedAt > summary.lastPayment) summary.lastPayment = recoveryCase.failedAt;
  }

  for (const summary of Array.from(customers.values())) {
    const customerCases = cases.filter(item => summary.caseIds.includes(item.id));
    summary.recoveryStatus = statusForCases(customerCases);
  }
  return Array.from(customers.values()).sort((left, right) => right.revenueAtRisk - left.revenueAtRisk || right.failedPayments - left.failedPayments || left.name.localeCompare(right.name));
}

export function buildCustomerDetail(summary: CustomerSummary, payments: Payment[], cases: RecoveryCase[], audit: AuditEvent[]): CustomerDetail {
  const customerPayments = payments.filter(item => summary.paymentIds.includes(item.id));
  const customerCases = cases.filter(item => summary.caseIds.includes(item.id));
  const timeline = [
    ...customerPayments.map(item => ({ id: `payment-${item.id}`, type: "payment" as const, label: item.status === "failed" ? "Payment failed" : "Payment received", date: item.createdAt, amount: item.amount, status: item.status })),
    ...customerCases.map(item => ({ id: `case-${item.id}`, type: "case" as const, label: `Recovery case ${item.status.replaceAll("_", " ").toLowerCase()}`, date: item.createdAt, amount: item.amount, status: item.status })),
    ...audit.map(item => ({ id: `audit-${item.id}`, type: "recovery" as const, label: item.message, date: item.createdAt, status: item.outcome || undefined })),
  ].sort((left, right) => right.date.getTime() - left.date.getTime());
  const totalRecovered = customerCases.filter(item => item.status === "RECOVERED").reduce((sum, item) => sum + item.amount, 0) + customerPayments.filter(item => item.status === "successful" && !item.recoveryCaseId).reduce((sum, item) => sum + item.amount, 0);
  const outstandingRisk = customerCases.filter(item => !isClosed(item.status)).reduce((sum, item) => sum + item.amount, 0) + customerPayments.filter(item => item.status === "failed" && !item.recoveryCaseId).reduce((sum, item) => sum + item.amount, 0);
  return { ...summary, payments: customerPayments, failedPaymentsHistory: customerPayments.filter(item => item.status === "failed"), revenueCases: customerCases, recoveryHistory: audit.sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime()), timeline, totalRecovered, outstandingRisk };
}

export function categorizeRecoveryCase(recoveryCase: RecoveryCase): QueueCategoryKey | null {
  if (recoveryCase.status === "RECOVERED") return null;
  if (["STOPPED", "EXPIRED"].includes(recoveryCase.status)) return "stopped";
  if (["ACTION_SENT", "AWAITING_PAYMENT"].includes(recoveryCase.status)) return "waiting";
  if (["APPROVAL_REQUIRED", "EXECUTION_FAILED"].includes(recoveryCase.status) || /support|manual|review/i.test(recoveryCase.recommendedAction)) return "manual-review";
  if (recoveryCase.recoverability >= 80 && recoveryCase.amount >= 50000) return "high-priority";
  return "standard";
}

export function categorizeRecoveryQueue(cases: RecoveryCase[]): QueueCategory[] {
  const definitions: Array<Omit<QueueCategory, "cases">> = [
    { key: "high-priority", label: "High priority", description: "High probability / high-value cases.", },
    { key: "standard", label: "Standard", description: "Normal recoverable cases.", },
    { key: "manual-review", label: "Manual review", description: "Cases requiring merchant intervention.", },
    { key: "waiting", label: "Waiting", description: "Action sent and waiting for customer payment.", },
    { key: "stopped", label: "Stopped", description: "Cases that cannot continue.", },
  ];
  return definitions.map(definition => ({ ...definition, cases: cases.filter(item => categorizeRecoveryCase(item) === definition.key) }));
}


export type IntelligenceBucket = { label: string; count: number; amount: number; share: number };
export type IntelligenceReport = {
  failureIntelligence: { byReason: IntelligenceBucket[]; byPaymentMethod: IntelligenceBucket[]; byAmountRange: IntelligenceBucket[]; byCustomer: IntelligenceBucket[]; byTime: IntelligenceBucket[]; byFrequency: IntelligenceBucket[] };
  recoveryIntelligence: { highIntent: RecoveryCase[]; lowIntent: RecoveryCase[]; bestOpportunities: RecoveryCase[]; riskSignals: Array<{ label: string; detail: string; count: number; amount: number }>; probabilityDistribution: IntelligenceBucket[] };
  decisionEngine: { flow: Array<{ id: string; label: string; detail: string; count: number }>; explanations: Array<{ caseId: number; customer: string; score: number; reason: string; action: string; explanation: string }> };
};

const amountRange = (amount: number) => amount < 25000 ? "₹0–25K" : amount <= 75000 ? "₹25–75K" : "₹75K+";
const percentShare = (count: number, total: number) => total ? Math.round((count / total) * 100) : 0;
function bucketsFrom<T>(items: T[], getKey: (item: T) => string, getAmount: (item: T) => number): IntelligenceBucket[] {
  const grouped = new Map<string, { count: number; amount: number }>();
  for (const item of items) {
    const key = getKey(item);
    const current = grouped.get(key) || { count: 0, amount: 0 };
    current.count += 1;
    current.amount += getAmount(item);
    grouped.set(key, current);
  }
  return Array.from(grouped.entries()).map(([label, value]) => ({ label, ...value, share: percentShare(value.count, items.length) })).sort((left, right) => right.amount - left.amount || right.count - left.count);
}

function timeRange(date: Date, referenceDate: Date) {
  const age = Math.max(0, referenceDate.getTime() - date.getTime());
  const day = 24 * 60 * 60 * 1000;
  return age < day ? "Last 24h" : age < 7 * day ? "1–7 days" : age < 30 * day ? "8–30 days" : "30+ days";
}

function frequencyRange(count: number) {
  return count === 1 ? "1 failure" : count <= 3 ? "2–3 failures" : "4+ failures";
}

type FailureRow = { customerName: string; customerEmail: string; amount: number; failureReason: string | null; method: string; createdAt: Date; failedAt?: Date };

export function buildIntelligenceReport(payments: Payment[], cases: RecoveryCase[], referenceDate = new Date()): IntelligenceReport {
  const failedPayments = payments.filter(payment => payment.status === "failed");
  const paymentByPaymentId = new Map(payments.map(item => [item.paymentId, item]));
  const failureRows: FailureRow[] = failedPayments.length ? failedPayments.map(payment => ({ customerName: payment.customerName, customerEmail: payment.customerEmail, amount: payment.amount, failureReason: payment.failureReason, method: payment.method, createdAt: payment.createdAt })) : cases.map(item => ({ customerName: item.customerName, customerEmail: item.customerEmail, amount: item.amount, failureReason: item.declineReason, method: "provider", createdAt: item.createdAt, failedAt: item.failedAt }));
  const customerCounts = new Map<string, number>();
  for (const row of failureRows) customerCounts.set(row.customerEmail || row.customerName, (customerCounts.get(row.customerEmail || row.customerName) || 0) + 1);
  const byCustomerRows = failureRows.map(row => ({ row, key: row.customerName || row.customerEmail }));
  const byFrequencyRows = Array.from(customerCounts.entries()).flatMap(([customer, count]) => Array.from({ length: count }, () => ({ customer, count, amount: failureRows.filter(row => (row.customerEmail || row.customerName) === customer).reduce((sum, row) => sum + row.amount, 0) / count })));
  const byReason = bucketsFrom(failureRows, row => row.failureReason || "Unknown", row => row.amount);
  const byPaymentMethod = bucketsFrom(failureRows, row => row.method || "Unknown", row => row.amount);
  const byAmountRange = bucketsFrom(failureRows, row => amountRange(row.amount), row => row.amount);
  const byCustomer = bucketsFrom(byCustomerRows, row => row.key || "Unknown customer", row => row.row.amount);
  const byTime = bucketsFrom(failureRows, row => timeRange(row.failedAt || row.createdAt, referenceDate), row => row.amount);
  const byFrequency = bucketsFrom(byFrequencyRows, row => frequencyRange(row.count), row => row.amount);
  const probabilityDistribution = bucketsFrom(cases, item => item.recoverability >= 80 ? "80–100%" : item.recoverability >= 60 ? "60–79%" : item.recoverability >= 40 ? "40–59%" : "0–39%", item => item.amount);
  const highIntent = cases.filter(item => item.recoverability >= 80).sort((left, right) => right.recoverability - left.recoverability || right.amount - left.amount);
  const lowIntent = cases.filter(item => item.recoverability < 60).sort((left, right) => left.recoverability - right.recoverability || right.amount - left.amount);
  const bestOpportunities = [...cases].filter(item => !isClosed(item.status)).sort((left, right) => right.amount * right.recoverability - left.amount * left.recoverability).slice(0, 6);
  const riskSignals = [
    { label: "Repeated customer failures", detail: "Customers with more than one failed payment.", count: byFrequencyRows.filter(item => item.count > 1).length, amount: byFrequencyRows.filter(item => item.count > 1).reduce((sum, item) => sum + item.amount, 0) },
    { label: "High-value exposure", detail: "Failed payments above ₹75K.", count: failureRows.filter(row => row.amount > 75000).length, amount: failureRows.filter(row => row.amount > 75000).reduce((sum, row) => sum + row.amount, 0) },
    { label: "Low-intent cases", detail: "Recovery probability below 60%.", count: lowIntent.length, amount: lowIntent.reduce((sum, item) => sum + item.amount, 0) },
  ].filter(signal => signal.count > 0);
  const statusCount = (statuses: string[]) => cases.filter(item => statuses.includes(item.status)).length;
  const flow = [
    { id: "payment", label: "Payment", detail: "Payment signal received", count: payments.length || cases.length },
    { id: "failure", label: "Failure", detail: "Authorization or gateway failure", count: failedPayments.length || cases.length },
    { id: "score", label: "Score", detail: "Probability model evaluates intent", count: cases.length },
    { id: "decision", label: "Decision", detail: "Policy selects the next safe step", count: statusCount(["RECOMMENDED", "APPROVAL_REQUIRED", "ACTION_QUEUED", "ACTION_SENT", "AWAITING_PAYMENT"]) },
    { id: "action", label: "Recommended action", detail: "Operator or automation is queued", count: statusCount(["ACTION_QUEUED", "ACTION_SENT"]) },
    { id: "recovery", label: "Recovery", detail: "Payment recovered or case closed", count: statusCount(["RECOVERED"]) },
  ];
  const explanations = bestOpportunities.map(item => {
    const relatedPayment = paymentByPaymentId.get(item.paymentId);
    const paymentSignal = relatedPayment?.failureReason || item.declineReason;
    return { caseId: item.id, customer: item.customerName, score: item.recoverability, reason: paymentSignal, action: item.recommendedAction, explanation: `${item.recoverability}% recovery probability because ${paymentSignal.replaceAll("_", " ")} is paired with a ${amountRange(item.amount)} payment signal. The engine recommends “${item.recommendedAction}” while the case is ${item.status.replaceAll("_", " ").toLowerCase()}.` };
  });
  return { failureIntelligence: { byReason, byPaymentMethod, byAmountRange, byCustomer, byTime, byFrequency }, recoveryIntelligence: { highIntent, lowIntent, bestOpportunities, riskSignals, probabilityDistribution }, decisionEngine: { flow, explanations } };
}

export type AuditLogRow = { id: number; caseId: string; caseNumericId: number; actor: string; action: string; reason: string; timestamp: Date; metadata: Record<string, unknown> };
export type AuditLogFilters = { caseId?: string; actor?: string; action?: string; date?: "today" | "week" | "month" };

function parseMetadata(value: string | null | undefined) {
  if (!value) return {};
  try { const parsed: unknown = JSON.parse(value); return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : { value: parsed }; } catch { return { raw: value }; }
}

export function buildAuditLogRows(events: AuditEvent[], cases: RecoveryCase[], fallbackActor = "System") : AuditLogRow[] {
  const caseMap = new Map(cases.map(item => [item.id, item]));
  return events.map(event => {
    const caseItem = caseMap.get(event.caseId);
    const metadata = parseMetadata(event.metadata);
    const resolvedActor = event.actor && event.actor !== "System" ? event.actor : fallbackActor;
    const noteReason = typeof metadata.note === "string" && metadata.note.trim() ? metadata.note.trim() : null;
    const resolvedReason =
      (event.reason && event.reason.trim()) ||
      noteReason ||
      caseItem?.declineReason?.replaceAll("_", " ") ||
      event.eventType.replaceAll("_", " ");
    return {
      id: event.id,
      caseId: caseItem ? `RC-${String(caseItem.id).padStart(5, "0")}` : `RC-${String(event.caseId).padStart(5, "0")}`,
      caseNumericId: event.caseId,
      actor: resolvedActor,
      action: event.message,
      reason: resolvedReason,
      timestamp: event.createdAt,
      metadata
    };
  });
}

export function filterAuditLogs(rows: AuditLogRow[], filters: AuditLogFilters, referenceDate = new Date()) {
  const utcDay = 24 * 60 * 60 * 1000;
  const reference = new Date(referenceDate.getTime());
  const startOfTodayUtc = Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), reference.getUTCDate());
  const dateStartMs = filters.date === "today" ? startOfTodayUtc : filters.date === "week" ? startOfTodayUtc - 6 * utcDay : filters.date === "month" ? startOfTodayUtc - 29 * utcDay : null;
  return rows.filter(row => (!filters.caseId || row.caseId.toLowerCase().includes(filters.caseId.toLowerCase().trim())) && (!filters.actor || row.actor === filters.actor) && (!filters.action || row.action === filters.action) && (dateStartMs === null || row.timestamp.getTime() >= dateStartMs));
}
