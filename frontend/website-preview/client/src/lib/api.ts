const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "")
  ?? (import.meta.env.NEXT_PUBLIC_API_BASE_URL as string | undefined)?.replace(/\/$/, "")
  ?? "http://localhost:8000";

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("razorrecover_token") || sessionStorage.getItem("razorrecover_token");
}

export function setAuthToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem("razorrecover_token", token);
  } else {
    localStorage.removeItem("razorrecover_token");
    sessionStorage.removeItem("razorrecover_token");
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((init?.headers as Record<string, string>) ?? {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    let errMessage = `Backend request failed (${response.status})`;
    try {
      const errData = await response.json();
      if (errData.detail) {
        if (typeof errData.detail === "string") {
          errMessage = errData.detail;
        } else if (Array.isArray(errData.detail) && errData.detail[0]?.msg) {
          errMessage = errData.detail[0].msg.replace(/^Value error,\s*/i, "");
        }
      } else if (errData.message) {
        errMessage = errData.message;
      }
    } catch (_) {}
    throw new Error(errMessage);
  }
  return response.json() as Promise<T>;
}

export type BackendCase = Record<string, unknown>;
export type BackendStats = Record<string, unknown>;
export type BackendAudit = Record<string, unknown>;
export type BackendWebhook = Record<string, unknown>;

export type DashboardStats = {
  atRisk: number;
  recovered: number;
  expectedRecovery: number;
  recoveryRate: number;
  totalCases: number;
  activeCases: number;
  totalAttempts: number;
  recoveredCases: number;
  failedCases: number;
  averageAttempts: number;
  declineReasons: Array<{ reason: string; count: number; amount: number }>;
  trend: Array<{ date: string | Date; amount: number; status: string }>;
};

export type CustomerRecord = {
  id: string | number;
  name: string;
  email: string;
  totalPayments: number;
  failedPayments: number;
  revenueAtRisk: number;
  revenueRecovered: number;
  recoveryCases: number;
  lastPayment?: string | Date | null;
  recoveryStatus: string;
};

export type CustomerDetail = CustomerRecord & {
  totalRecovered: number;
  outstandingRisk: number;
  payments: Array<{ id: string | number; paymentId: string; amount: number; status: string; method: string; createdAt: string | Date }>;
  failedPaymentsHistory: Array<{ id: string | number; paymentId: string; amount: number; failureReason?: string | null }>;
  revenueCases: Array<{ id: number; recommendedAction: string; amount: number; status: string }>;
  recoveryHistory: Array<{ id: number; message: string; outcome: string | null; createdAt: Date }>;
  timeline: Array<{ id: string | number; type: string; label: string; date: string | Date; status?: string; amount?: number }>;
};

export const api = {
  signup: (payload: { username: string; email: string; password: string; confirmPassword?: string }) =>
    request<{ success: boolean; message?: string; user?: any }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  register: (payload: { username?: string; name?: string; email: string; password: string; confirmPassword?: string }) =>
    request<{ success: boolean; message?: string; user?: any }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({
        username: payload.username || payload.name || payload.email.split("@")[0],
        email: payload.email,
        password: payload.password,
        confirmPassword: payload.confirmPassword,
      }),
    }),
  login: (payload: { username_or_email?: string; email?: string; username?: string; password: string }) =>
    request<{ success: boolean; access_token?: string; user?: any }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        username_or_email: payload.username_or_email || payload.email || payload.username,
        password: payload.password,
      }),
    }),
  logout: async () => {
    setAuthToken(null);
    return { success: true };
  },
  getCurrentUser: () => request<{ id: number; username: string; email: string; role?: string; razorpay_account_id?: string | null; created_at?: string }>("/api/auth/me"),
  linkRazorpayAccount: (razorpayAccountId: string) =>
    request<{ success: boolean; user_id: number; razorpay_account_id: string }>("/api/auth/razorpay-account", {
      method: "PUT",
      body: JSON.stringify({ razorpay_account_id: razorpayAccountId }),
    }),
  getDashboardStats: async (): Promise<DashboardStats> => {
    const data = await request<any>("/api/dashboard/stats");
    
    let cases: any[] = [];
    try {
      cases = await request<any[]>("/api/revenue-cases");
    } catch (e) {
      console.error("Failed to fetch cases for stats", e);
    }
    
    const declineReasonsMap = new Map<string, { count: number; amount: number }>();
    const trendMap = new Map<string, { amount: number; status: string }>();

    for (const c of cases) {
      if (c.failure_reason) {
        const reason = c.failure_reason;
        const current = declineReasonsMap.get(reason) || { count: 0, amount: 0 };
        current.count += 1;
        current.amount += c.amount || 0;
        declineReasonsMap.set(reason, current);
      }
      
      const dateStr = c.created_at || c.updated_at;
      if (dateStr) {
        const dateKey = new Date(dateStr).toISOString().split('T')[0];
        const trendCurrent = trendMap.get(dateKey) || { amount: 0, status: c.status };
        trendCurrent.amount += c.amount || 0;
        if (c.status === "RECOVERED") {
           trendCurrent.status = "RECOVERED";
        }
        trendMap.set(dateKey, trendCurrent);
      }
    }

    const declineReasons = Array.from(declineReasonsMap.entries()).map(([reason, stats]) => ({
      reason,
      count: stats.count,
      amount: stats.amount
    })).sort((a, b) => b.amount - a.amount);

    const trend = Array.from(trendMap.entries()).map(([date, stats]) => ({
      date,
      amount: stats.amount,
      status: stats.status
    })).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    return {
      atRisk: data.revenue_at_risk || 0,
      recovered: data.revenue_recovered || 0,
      expectedRecovery: data.expected_recovery || 0,
      recoveryRate: data.recovery_rate ? Number(Number(data.recovery_rate).toFixed(2)) : 0,
      totalCases: data.failed_payments || 0,
      activeCases: data.active_cases || 0,
      totalAttempts: data.recovery_attempts || 0,
      recoveredCases: data.successful_recoveries || 0,
      failedCases: data.failed_payments - data.successful_recoveries,
      averageAttempts: Number(((data.recovery_attempts || 0) / (data.failed_payments || 1)).toFixed(2)),
      declineReasons,
      trend,
    };
  },
  getRevenueCases: () => request<BackendCase[]>("/api/revenue-cases"),
  getRevenueCase: (id: number) => request<BackendCase>(`/api/revenue-cases/${id}`),
  getRecoveryQueue: () => request<Record<string, BackendCase[]>>("/api/recovery/queue"),
  executeRecovery: (id: number) => request<Record<string, unknown>>(`/recovery/cases/${id}/execute`, { method: "POST" }),
  stopRecovery: (id: number) => request<Record<string, unknown>>(`/recovery/cases/${id}/stop`, { method: "POST" }),
  getAuditLogs: async (filters?: { caseId?: string; actor?: string; action?: string; date?: string }) => {
    let url = "/api/audit-logs";
    if (filters?.caseId) {
      const cleanId = filters.caseId.replace(/[^0-9]/g, '');
      if (cleanId) {
        url += `?case_id=${cleanId}`;
      }
    }
    const data = await request<any[]>(url);
    
    let logs = data.map(log => {
      let parsedMeta = {};
      if (log.metadata) {
        try {
          parsedMeta = typeof log.metadata === "string" ? JSON.parse(log.metadata) : log.metadata;
        } catch (_) {
          parsedMeta = { raw: log.metadata };
        }
      }
      return {
        id: log.id,
        caseId: `RC-${String(log.case_id).padStart(5, "0")}`,
        caseNumericId: log.case_id,
        actor: log.actor,
        action: log.action,
        reason: log.reason,
        timestamp: new Date(log.created_at),
        metadata: parsedMeta
      };
    });

    if (filters?.caseId) {
      const searchTerm = filters.caseId.trim().toLowerCase();
      const cleanNum = searchTerm.replace(/[^0-9]/g, '');
      logs = logs.filter(l => 
        l.caseId.toLowerCase().includes(searchTerm) ||
        (cleanNum ? String(l.caseNumericId) === cleanNum : false)
      );
    }

    if (filters?.actor) {
      logs = logs.filter(l => l.actor === filters.actor);
    }

    if (filters?.action) {
      logs = logs.filter(l => l.action === filters.action);
    }

    if (filters?.date) {
      const now = new Date();
      logs = logs.filter(l => {
        const d = new Date(l.timestamp);
        if (isNaN(d.getTime())) return false;
        if (filters.date === "today") {
          return d.getFullYear() === now.getFullYear() &&
                 d.getMonth() === now.getMonth() &&
                 d.getDate() === now.getDate();
        }
        if (filters.date === "week") {
          const diffMs = now.getTime() - d.getTime();
          return diffMs >= 0 && diffMs <= 7 * 24 * 60 * 60 * 1000;
        }
        if (filters.date === "month") {
          const diffMs = now.getTime() - d.getTime();
          return diffMs >= 0 && diffMs <= 30 * 24 * 60 * 60 * 1000;
        }
        return true;
      });
    }
    return logs as any[];
  },
  getCustomers: (search?: string) => {
    let url = "/api/customers";
    if (search) url += `?search=${encodeURIComponent(search)}`;
    return request<CustomerRecord[]>(url);
  },
  getCustomerDetail: (id: string) => request<CustomerDetail>(`/api/customers/${encodeURIComponent(id)}`),
  getWebhooks: () => request<{ events: BackendWebhook[], health: any }>("/api/webhooks"),
  askCopilot: (message: string) => request<{ success: boolean; answer?: string; relatedCases?: any[]; relatedAnalytics?: any[] }>("/api/copilot/ask", { method: "POST", body: JSON.stringify({ message }) }),
};
