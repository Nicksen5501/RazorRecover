const FASTAPI_URL = process.env.BACKEND_URL || "http://127.0.0.1:8000";

export interface FastAPICase {
  id: number;
  customer_id: string | null;
  order_id: string | null;
  payment_id: string | null;
  original_payment_id: string | null;
  recovery_payment_id: string | null;
  recovery_link_id: string | null;
  recovery_link_url: string | null;
  recovered_amount: number | null;
  case_type: string | null;
  amount: number;
  failure_reason: string | null;
  recovery_probability: number | null;
  expected_recovery: number | null;
  recommended_action: string | null;
  recovery_strategy: string | null;
  attempt_count: number;
  max_attempts: number | null;
  last_action_type: string | null;
  last_action_at: string | null;
  next_action_at: string | null;
  status: string;
  stop_reason: string | null;
  created_at: string;
  updated_at: string | null;
}

export interface FastAPIAuditLog {
  id: number;
  case_id: number | null;
  actor: string;
  action: string;
  reason: string | null;
  metadata: any;
  created_at: string;
}

export function formatCustomerName(customerId: string | null): string {
  if (!customerId) return "Merchant Customer";
  if (customerId.includes("@")) {
    const parts = customerId.split("@")[0].split(/[._-]/);
    return parts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(" ");
  }
  return customerId;
}

export function formatCustomerEmail(customerId: string | null): string {
  if (!customerId) return "customer@example.com";
  if (customerId.includes("@")) return customerId;
  return `${customerId}@customer.com`;
}

export function mapFastAPICaseToFrontend(item: FastAPICase) {
  const amountInPaise = Math.round(item.amount * 100);
  const probPercentage = item.recovery_probability !== null && item.recovery_probability !== undefined
    ? (item.recovery_probability <= 1 ? Math.round(item.recovery_probability * 100) : Math.round(item.recovery_probability))
    : 75;

  return {
    id: item.id,
    userId: 1,
    paymentId: item.payment_id || item.original_payment_id || `pay_RC_${item.id}`,
    originalPayment: item.original_payment_id || item.payment_id || `pay_RC_${item.id}`,
    customerName: formatCustomerName(item.customer_id),
    customerEmail: formatCustomerEmail(item.customer_id),
    amount: amountInPaise,
    currency: "INR",
    declineReason: item.failure_reason || "payment_failed",
    declineDetail: item.failure_reason ? `Decline reason: ${item.failure_reason}` : "Payment authorization failed",
    recoverability: probPercentage,
    status: item.status as any,
    attempts: item.attempt_count || 0,
    recommendedAction: item.recommended_action || item.recovery_strategy || "Send reminder",
    failedAt: new Date(item.created_at),
    createdAt: new Date(item.created_at),
    updatedAt: new Date(item.updated_at || item.created_at),
    recoveryLinkUrl: item.recovery_link_url || null,
  };
}

export async function fetchFastAPICases(): Promise<ReturnType<typeof mapFastAPICaseToFrontend>[]> {
  const res = await fetch(`${FASTAPI_URL}/api/revenue-cases`);
  if (!res.ok) throw new Error(`FastAPI error: ${res.statusText}`);
  const data: FastAPICase[] = await res.json();
  return data.map(mapFastAPICaseToFrontend);
}

export async function fetchFastAPICaseDetail(caseId: number) {
  const [caseRes, auditRes] = await Promise.all([
    fetch(`${FASTAPI_URL}/api/revenue-cases/${caseId}`),
    fetch(`${FASTAPI_URL}/api/audit-logs?case_id=${caseId}`)
  ]);

  if (!caseRes.ok) throw new Error(`Case not found (${caseRes.status})`);
  const rawCase: FastAPICase = await caseRes.json();
  const caseItem = mapFastAPICaseToFrontend(rawCase);

  let audit: any[] = [];
  if (auditRes.ok) {
    const rawAudit: FastAPIAuditLog[] = await auditRes.json();
    audit = rawAudit.map(log => ({
      id: log.id,
      caseId: log.case_id || caseId,
      actor: log.actor || "RECOVERY_ENGINE",
      action: log.action,
      message: log.reason || log.action,
      outcome: log.action || "recorded",
      createdAt: new Date(log.created_at)
    }));
  }

  return { caseItem, audit };
}

export async function fetchFastAPIDashboardStats() {
  const res = await fetch(`${FASTAPI_URL}/api/dashboard/stats`);
  if (!res.ok) throw new Error(`FastAPI stats error: ${res.statusText}`);
  const stats = await res.json();
  const cases = await fetchFastAPICases();

  const recovered = cases.filter(item => item.status === "RECOVERED");
  const atRisk = cases.filter(item => !["RECOVERED", "STOPPED", "EXPIRED"].includes(item.status));
  const amount = (rows: typeof cases) => rows.reduce((sum, item) => sum + item.amount, 0);

  const byReason = cases.reduce<Record<string, { reason: string; count: number; amount: number }>>((acc, item) => {
    const current = acc[item.declineReason] ?? { reason: item.declineReason, count: 0, amount: 0 };
    current.count += 1;
    current.amount += item.amount;
    acc[item.declineReason] = current;
    return acc;
  }, {});

  const atRiskPaise = Math.round(stats.revenue_at_risk * 100);
  const recoveredPaise = Math.round(stats.revenue_recovered * 100);
  const recRate = typeof stats.recovery_rate === 'number' ? Math.round(stats.recovery_rate * 10) / 10 : 0;

  return {
    totalCases: stats.failed_payments || cases.length,
    atRisk: atRiskPaise || amount(atRisk),
    recovered: recoveredPaise || amount(recovered),
    recoveredCases: stats.successful_recoveries || recovered.length,
    failedCases: cases.length - (stats.successful_recoveries || recovered.length),
    totalAttempts: cases.reduce((sum, item) => sum + item.attempts, 0),
    averageAttempts: cases.length ? Math.round((cases.reduce((sum, item) => sum + item.attempts, 0) / cases.length) * 10) / 10 : 0,
    recoveryRate: recRate,
    activeCases: stats.active_cases || atRisk.length,
    declineReasons: Object.values(byReason).sort((a, b) => b.amount - a.amount),
    trend: cases.slice(0, 7).reverse().map(item => ({ date: item.failedAt, amount: item.amount, status: item.status })),
  };
}

export async function executeFastAPIRecoveryAction(caseId: number, actionType: string) {
  const res = await fetch(`${FASTAPI_URL}/recovery/cases/${caseId}/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" }
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || err.reason || `Execution failed (${res.status})`);
  }
  return res.json();
}

export async function stopFastAPIRecovery(caseId: number) {
  const res = await fetch(`${FASTAPI_URL}/recovery/cases/${caseId}/stop`, {
    method: "POST",
    headers: { "Content-Type": "application/json" }
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || err.reason || `Stop recovery failed (${res.status})`);
  }
  return res.json();
}

export async function fetchFastAPIRecoveryQueue() {
  const res = await fetch(`${FASTAPI_URL}/api/recovery/queue`);
  const cases = await fetchFastAPICases();

  if (!res.ok) {
    throw new Error(`Failed to fetch recovery queue: ${res.statusText}`);
  }

  const queueData = await res.json();
  const mapQueueItem = (item: any) => {
    const existing = cases.find(c => c.id === item.id);
    if (existing) {
      return { ...existing, amount: item.amount };
    }
    return {
      id: item.id,
      userId: 1,
      paymentId: `pay_RC_${item.id}`,
      originalPayment: `pay_RC_${item.id}`,
      customerName: "Merchant Customer",
      customerEmail: "customer@example.com",
      amount: item.amount,
      currency: "INR",
      declineReason: item.failure_reason || "payment_failed",
      declineDetail: item.failure_reason || "Payment declined",
      recoverability: Math.round((item.recovery_probability || 0.75) * 100),
      status: item.status,
      attempts: item.attempt_count || 0,
      recommendedAction: "Send reminder",
      failedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  };

  return [
    { key: "high-priority", label: "HIGH PRIORITY", cases: (queueData.HIGH_PRIORITY || []).map(mapQueueItem) },
    { key: "standard", label: "STANDARD", cases: (queueData.STANDARD || []).map(mapQueueItem) },
    { key: "manual-review", label: "MANUAL REVIEW", cases: (queueData.MANUAL_REVIEW || []).map(mapQueueItem) },
    { key: "waiting", label: "WAITING", cases: (queueData.WAITING || []).map(mapQueueItem) },
    { key: "stopped", label: "STOPPED", cases: (queueData.STOPPED || []).map(mapQueueItem) }
  ];
}

export async function fetchFastAPIAuditLogs() {
  const res = await fetch(`${FASTAPI_URL}/api/audit-logs`);
  if (!res.ok) throw new Error(`Audit logs fetch failed (${res.status})`);
  const rawLogs: FastAPIAuditLog[] = await res.json();
  return rawLogs.map(log => ({
    id: log.id,
    caseId: log.case_id || 1,
    actor: log.actor || "RECOVERY_ENGINE",
    action: log.action,
    message: log.reason || log.action,
    outcome: log.action || "recorded",
    createdAt: new Date(log.created_at)
  }));
}

export async function fetchFastAPIWebhooks() {
  const res = await fetch(`${FASTAPI_URL}/api/webhooks`);
  if (!res.ok) return { events: [], health: { connected: true, lastEvent: null, lastSuccessfulEvent: null, failedEvents: 0, processingStatus: "Active" } };
  return res.json();
}

export async function askFastAPICopilot(message: string) {
  const res = await fetch(`${FASTAPI_URL}/api/copilot`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Copilot request failed (${res.status})`);
  }
  return res.json();
}
