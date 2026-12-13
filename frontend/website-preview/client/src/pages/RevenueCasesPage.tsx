import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  CircleDollarSign,
  Database,
  Filter,
  Inbox,
  LogOut,
  MoreHorizontal,
  PanelTop,
  Search,
  ShieldCheck,
  Sparkles,
  WalletCards,
  X,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { api } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import LaserFlow from "@/components/LaserFlow";
import { Logo } from "@/components/Logo";

export const LIFECYCLE_STATUSES = [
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
  "EXPIRED",
] as const;

export type LifecycleStatus = (typeof LIFECYCLE_STATUSES)[number];

export type RevenueCase = {
  id: string;
  backendId: number;
  customer: string;
  email: string;
  originalPayment: string;
  amount: number;
  failureReason: string;
  recoveryProbability: number;
  expectedRecovery: number;
  recommendedAction: string;
  status: LifecycleStatus;
  attempts: number;
  createdAt: Date;
  updatedAt: Date;
};

type FilterState = {
  status: string;
  amount: string;
  probability: string;
  failureReason: string;
  date: string;
  recommendedAction: string;
  search: string;
};

const nav = [
  ["Overview", "/app/overview", "01"],
  ["Payments", "/app/payments", "02"],
  ["Revenue Cases", "/app/revenue-cases", "03"],
  ["Customers", "/app/customers", "04"],
  ["Recovery Queue", "/app/recovery-queue", "05"],
  ["Intelligence", "/app/intelligence", "06"],
  ["Analytics", "/app/analytics", "07"],
  ["AI Copilot", "/app/copilot", "08"],
  ["Audit Logs", "/app/audit-logs", "09"],
  ["Webhooks", "/app/webhooks", "10"],
  ["Integrations", "/app/integrations", "11"],
  ["Settings", "/app/settings", "13"],
] as const;

const statusMeta: Record<LifecycleStatus, { label: string; className: string }> = {
  DETECTED: { label: "Detected", className: "status-detected" },
  SCORING: { label: "Scoring", className: "status-scoring" },
  RECOMMENDED: { label: "Recommended", className: "status-recommended" },
  APPROVAL_REQUIRED: { label: "Approval required", className: "status-approval" },
  ACTION_QUEUED: { label: "Action queued", className: "status-queued" },
  ACTION_SENT: { label: "Action sent", className: "status-sent" },
  AWAITING_PAYMENT: { label: "Awaiting payment", className: "status-awaiting" },
  RECOVERED: { label: "Recovered", className: "status-recovered" },
  STOPPED: { label: "Stopped", className: "status-stopped" },
  EXECUTION_FAILED: { label: "Execution failed", className: "status-failed" },
  EXPIRED: { label: "Expired", className: "status-expired" },
};

const money = (amount: number) => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase());
const formatDate = (value: Date | string | number | null | undefined) => value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "2-digit" }) : "—";

export function filterRevenueCases(rows: RevenueCase[], filters: FilterState, referenceDate = new Date()): RevenueCase[] {
  const utcDay = 24 * 60 * 60 * 1000;
  const reference = new Date(referenceDate.getTime());
  const startOfTodayUtc = Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), reference.getUTCDate());
  const dateStartMs = filters.date === "today" ? startOfTodayUtc : filters.date === "week" ? startOfTodayUtc - 6 * utcDay : filters.date === "month" ? startOfTodayUtc - 29 * utcDay : null;
  return rows.filter(row => {
    const searchable = `${row.id} ${row.customer} ${row.email} ${row.originalPayment} ${row.failureReason}`.toLowerCase();
    const matchesSearch = !filters.search || searchable.includes(filters.search.toLowerCase().trim());
    const matchesStatus = !filters.status || row.status === filters.status;
    const matchesAmount = !filters.amount || (filters.amount === "under-25" ? row.amount < 25000 : filters.amount === "25-75" ? row.amount >= 25000 && row.amount <= 75000 : row.amount > 75000);
    const matchesProbability = !filters.probability || (filters.probability === "high" ? row.recoveryProbability >= 80 : filters.probability === "medium" ? row.recoveryProbability >= 60 && row.recoveryProbability < 80 : row.recoveryProbability < 60);
    const matchesReason = !filters.failureReason || row.failureReason === filters.failureReason;
    const matchesAction = !filters.recommendedAction || row.recommendedAction === filters.recommendedAction;
    const matchesDate = dateStartMs === null || row.createdAt.getTime() >= dateStartMs;
    return matchesSearch && matchesStatus && matchesAmount && matchesProbability && matchesReason && matchesAction && matchesDate;
  });
}

function Shell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [location] = useLocation();
  return (
    <div className="ops-shell cases-shell">
      <aside className="ops-rail" aria-label="Workspace navigation">
        <div className="ops-rail-brand"><Link href="/" aria-label="Return to RazorRecover home"><Logo /></Link></div>
        <div className="ops-rail-label">Workspace</div>
        <nav className="ops-nav" aria-label="Workspace modules">
          {nav.slice(0, 10).map(([name, href, number]) => <Link key={href} className={location === href ? "active" : ""} href={href}><span aria-hidden="true">{number}</span>{name}</Link>)}
        </nav>
        <div className="ops-rail-label mt-7">System</div>
        <nav className="ops-nav" aria-label="System modules">
          {nav.slice(10).map(([name, href, number]) => <Link key={href} className={location === href ? "active" : ""} href={href}><span aria-hidden="true">{number}</span>{name}</Link>)}
        </nav>
        <div className="ops-rail-bottom">
          <div className="rail-status"><i aria-hidden="true" />{user ? `Signed in as ${user.name || "operator"}` : "Preview workspace"}</div>
          <button onClick={logout} className="ops-signout" type="button"><LogOut size={14} aria-hidden="true" /> Sign out</button>
        </div>
      </aside>
      <div className="ops-content">
        <header className="ops-header">
          <Link className="back-hero" href="/app/overview">← Overview</Link>
          <div className="ops-header-right"><span className="cases-header-badge"><Activity size={13} aria-hidden="true" /> Recovery operations</span><div className="operator"><span aria-hidden="true">{(user?.name || "O").charAt(0)}</span>{user?.name || "Operator"}</div></div>
        </header>
        {children}
      </div>
    </div>
  );
}

function SelectFilter({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: Array<[string, string]> }) {
  return <label className="cases-filter"><span>{label}</span><select value={value} onChange={event => onChange(event.target.value)} aria-label={label}><option value="">All</option>{options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}</select><ChevronDown size={13} aria-hidden="true" /></label>;
}

function StatusPill({ status }: { status: LifecycleStatus }) {
  const meta = statusMeta[status];
  return <span className={`cases-status ${meta.className}`}><i aria-hidden="true" />{meta.label}</span>;
}

export default function RevenueCasesPage() {
  const { user } = useAuth();
  const casesQuery = useQuery({ queryKey: ["revenueCases"], queryFn: () => api.getRevenueCases(), enabled: Boolean(user) });
  const utils = trpc.useUtils();
  const bulkUpdate = trpc.recovery.bulkUpdateStatus.useMutation({
    onSuccess: result => {
      setNotice(`${result.updatedCaseIds.length} ${result.updatedCaseIds.length === 1 ? "case" : "cases"} updated to ${statusMeta[result.status as LifecycleStatus].label}.`);
      setSelectedIds(new Set());
      void casesQuery.refetch();
      void utils.recovery.metrics.invalidate();
    },
    onError: error => setNotice(`Could not update cases: ${error.message}`),
  });
  const [filters, setFilters] = useState<FilterState>({ status: "", amount: "", probability: "", failureReason: "", date: "", recommendedAction: "", search: "" });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState("");
  const selectAllRef = useRef<HTMLInputElement>(null);

  const sourceRows = useMemo<RevenueCase[]>(() => ((casesQuery.data as any[]) ?? []).map(item => {
    const rawCustomer = typeof item.customer_id === "string" ? item.customer_id.trim() : "";
    const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawCustomer);
    const displayName = !rawCustomer
      ? "Unassigned customer"
      : rawCustomer.includes("@")
        ? rawCustomer.split("@")[0].split(/[._-]/).filter(Boolean).map((p: string) => p.charAt(0).toUpperCase() + p.slice(1)).join(" ") || rawCustomer
        : rawCustomer;
    return {
      id: `RC-${String(item.id).padStart(5, "0")}`,
      backendId: item.id,
      customer: displayName,
      email: hasEmail ? rawCustomer : "Email unavailable",
      originalPayment: item.original_payment_id || item.payment_id,
      amount: item.amount,
      failureReason: titleCase(item.failure_reason || "unknown"),
      recoveryProbability: item.recovery_probability ? item.recovery_probability * 100 : 0,
      expectedRecovery: item.expected_recovery || 0,
      recommendedAction: item.recommended_action || "NONE",
      status: item.status,
      attempts: item.attempt_count || 0,
      createdAt: new Date(item.created_at),
      updatedAt: new Date(item.updated_at),
    };
  }), [casesQuery.data]);

  const rowsWithOverrides = sourceRows;
  const visibleRows = useMemo(() => filterRevenueCases(rowsWithOverrides, filters), [rowsWithOverrides, filters]);
  const selectedVisibleRows = visibleRows.filter(row => selectedIds.has(row.id));
  const allVisibleSelected = visibleRows.length > 0 && selectedVisibleRows.length === visibleRows.length;
  const someVisibleSelected = selectedVisibleRows.length > 0 && !allVisibleSelected;
  const totalAtRisk = rowsWithOverrides.filter(row => !["RECOVERED", "STOPPED", "EXPIRED"].includes(row.status)).reduce((sum, row) => sum + row.amount, 0);
  const expectedRecovery = rowsWithOverrides.filter(row => !["RECOVERED", "STOPPED"].includes(row.status)).reduce((sum, row) => sum + row.expectedRecovery, 0);
  const recoveryRate = rowsWithOverrides.length ? Math.round(rowsWithOverrides.reduce((sum, row) => sum + row.recoveryProbability, 0) / rowsWithOverrides.length) : 0;
  const reasons = Array.from(new Set(sourceRows.map(row => row.failureReason))).sort();
  const actions = Array.from(new Set(sourceRows.map(row => row.recommendedAction))).sort();

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someVisibleSelected;
  }, [someVisibleSelected]);

  useEffect(() => {
    setSelectedIds(current => new Set(Array.from(current).filter(id => visibleRows.some(row => row.id === id))));
  }, [visibleRows]);

  const updateFilter = (key: keyof FilterState, value: string) => setFilters(current => ({ ...current, [key]: value }));
  const clearFilters = () => setFilters({ status: "", amount: "", probability: "", failureReason: "", date: "", recommendedAction: "", search: "" });
  const toggleAll = () => setSelectedIds(current => allVisibleSelected ? new Set(Array.from(current).filter(id => !visibleRows.some(row => row.id === id))) : new Set(Array.from(current).concat(visibleRows.map(row => row.id))));
  const toggleRow = (id: string) => setSelectedIds(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const runBulkAction = (status: LifecycleStatus) => {
    if (!selectedVisibleRows.length || bulkUpdate.isPending) return;
    bulkUpdate.mutate({ caseIds: selectedVisibleRows.map(row => row.backendId), status });
  };

  return <Shell>
    <main className="ops-main module-main cases-main">
      <div className="cases-laser-layer" aria-hidden="true"><LaserFlow horizontalBeamOffset={0.05} verticalBeamOffset={-0.02} horizontalSizing={0.82} verticalSizing={3.2} wispSpeed={29} flowStrength={0.48} fogIntensity={0.34} fogScale={0.36} fogFallSpeed={0.28} decay={1.72} falloffStart={1.6} color="#aaa0ff" backgroundColor="#0d1023" /></div>
      <div className="cases-content">
        <div className="section-index"><Link href="/app/overview">Workspace</Link> / Revenue Cases · 03 / REVENUE CASES</div>
        <div className="cases-hero">
          <div><div className="ops-kicker"><span /> REVENUE RECOVERY · CASE CONTROL</div><h1>Make every case<br /><em>worth pursuing.</em></h1><p>A focused ledger for failed payments, recovery probability, and the next best action — from detection through resolution.</p></div>
          <div className="cases-orb" aria-hidden="true"><Sparkles size={19} /><span>CASE<br />SIGNAL</span></div>
        </div>
        <div className="cases-kpis" aria-label="Revenue case summary">
          <div><CircleDollarSign size={16} aria-hidden="true" /><small>Revenue at risk</small><strong>{money(totalAtRisk)}</strong><span>Active recovery exposure</span></div>
          <div><WalletCards size={16} aria-hidden="true" /><small>Expected recovery</small><strong>{money(expectedRecovery)}</strong><span>Probability-weighted view</span></div>
          <div><Activity size={16} aria-hidden="true" /><small>Average probability</small><strong>{recoveryRate}%</strong><span>Across {rowsWithOverrides.length} cases</span></div>
          <div><PanelTop size={16} aria-hidden="true" /><small>Case throughput</small><strong>{visibleRows.length} visible</strong><span>{casesQuery.isLoading ? "Loading live records" : casesQuery.isError ? "Source unavailable" : casesQuery.data?.length ? "Live backend records" : user ? "No records yet" : "Sign in to load records"}</span></div>
        </div>

        <div className="cases-status-rail" aria-label="Recovery lifecycle statuses">
          {LIFECYCLE_STATUSES.map(status => <span key={status} className={filters.status === status ? "active" : ""} onClick={() => updateFilter("status", filters.status === status ? "" : status)} role="button" tabIndex={0} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") updateFilter("status", filters.status === status ? "" : status); }}><i className={statusMeta[status].className} aria-hidden="true" />{statusMeta[status].label}</span>)}
        </div>

        <section className="cases-ledger" aria-labelledby="cases-ledger-title">
          <div className="cases-ledger-heading"><div><div className="panel-kicker">RECOVERY CASE LEDGER</div><h2 id="cases-ledger-title">All revenue cases <span>{rowsWithOverrides.length}</span></h2></div><div className="cases-ledger-meta"><span><i aria-hidden="true" /> Live view</span><button type="button" className="cases-quiet-button" aria-label="Select all visible cases" onClick={toggleAll} title="Toggle select all visible cases"><MoreHorizontal size={17} /></button></div></div>
          <div className="cases-toolbar-top">
            <label className="cases-search" htmlFor="cases-search"><Search size={15} aria-hidden="true" /><span className="sr-only">Search cases</span><input id="cases-search" value={filters.search} onChange={event => updateFilter("search", event.target.value)} placeholder="Search case, payment, or customer" autoComplete="off" /></label>
            <div className="cases-filter-label"><Filter size={14} aria-hidden="true" /> Refine view</div>
            <button type="button" className="cases-clear-button" onClick={clearFilters}>Clear filters <X size={13} /></button>
          </div>
          <div className="cases-filters" role="group" aria-label="Filter revenue cases">
            <SelectFilter label="Status" value={filters.status} onChange={value => updateFilter("status", value)} options={LIFECYCLE_STATUSES.map(status => [status, statusMeta[status].label])} />
            <SelectFilter label="Amount" value={filters.amount} onChange={value => updateFilter("amount", value)} options={[["under-25", "Under ₹25k"], ["25-75", "₹25k – ₹75k"], ["over-75", "Over ₹75k"]]} />
            <SelectFilter label="Probability" value={filters.probability} onChange={value => updateFilter("probability", value)} options={[["high", "80% and above"], ["medium", "60% – 79%"], ["low", "Below 60%"]]} />
            <SelectFilter label="Failure reason" value={filters.failureReason} onChange={value => updateFilter("failureReason", value)} options={reasons.map(reason => [reason, reason])} />
            <SelectFilter label="Date" value={filters.date} onChange={value => updateFilter("date", value)} options={[["today", "Today"], ["week", "Last 7 days"], ["month", "Last 30 days"]]} />
            <SelectFilter label="Recommended action" value={filters.recommendedAction} onChange={value => updateFilter("recommendedAction", value)} options={actions.map(action => [action, action])} />
          </div>
          {notice && <div className="cases-notice" role="status"><Check size={14} aria-hidden="true" />{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss notification"><X size={13} /></button></div>}
          {selectedVisibleRows.length > 0 && <div className="cases-bulk-bar"><div><span className="cases-bulk-count">{selectedVisibleRows.length}</span><strong>{selectedVisibleRows.length === 1 ? "case" : "cases"} selected</strong><span className="cases-bulk-caption">Bulk action applies to the visible selection</span></div><div className="cases-bulk-actions"><button type="button" onClick={() => runBulkAction("ACTION_QUEUED")}><ArrowUpRight size={14} /> Queue action</button><button type="button" className="danger" onClick={() => runBulkAction("STOPPED")}><X size={14} /> Stop cases</button></div></div>}
          <div className="cases-table-scroll">
            <table className="cases-table"><colgroup><col className="select-col" /><col className="case-id-col" /><col className="customer-col" /><col className="payment-col" /><col className="amount-col" /><col className="reason-col" /><col className="probability-col" /><col className="expected-col" /><col className="action-col" /><col className="status-col" /><col className="attempts-col" /><col className="date-col" /><col className="date-col" /></colgroup>
              <thead><tr><th><input ref={selectAllRef} type="checkbox" checked={allVisibleSelected} onChange={toggleAll} aria-label="Select all visible cases" /></th><th>Case ID</th><th>Customer</th><th>Original payment</th><th>Amount</th><th>Failure reason</th><th>Recovery probability</th><th>Expected recovery</th><th>Recommended action</th><th>Status</th><th>Attempts</th><th>Created</th><th>Updated</th></tr></thead>
              <tbody>{visibleRows.map(row => <tr key={row.id} className={selectedIds.has(row.id) ? "selected" : ""}><td><input type="checkbox" checked={selectedIds.has(row.id)} onChange={() => toggleRow(row.id)} aria-label={`Select ${row.id}`} /></td><td><strong className="cases-id">{row.id}</strong></td><td><div className="cases-customer"><strong>{row.customer}</strong><small>{row.email}</small></div></td><td><span className="cases-payment"><Database size={12} aria-hidden="true" />{row.originalPayment}</span></td><td><strong className="cases-amount">{money(row.amount)}</strong><small className="cases-currency">INR</small></td><td><span className="cases-reason" title={row.failureReason}>{row.failureReason}</span></td><td><div className="cases-probability"><strong>{row.recoveryProbability}%</strong><i><b style={{ width: `${row.recoveryProbability}%` }} /></i></div></td><td><strong className="cases-expected">{money(row.expectedRecovery)}</strong></td><td><span className="cases-action"><Bot size={12} aria-hidden="true" />{row.recommendedAction}</span></td><td><StatusPill status={row.status} /></td><td><span className="cases-attempts">{row.attempts}</span></td><td><small className="cases-date">{formatDate(row.createdAt)}</small></td><td><small className="cases-date">{formatDate(row.updatedAt)}</small></td></tr>)}{visibleRows.length === 0 && <tr className="cases-state-row"><td colSpan={13}><div className="cases-empty"><AlertCircle size={18} aria-hidden="true" /><div><strong>{casesQuery.isLoading ? "Loading live case records…" : casesQuery.isError ? "Live cases could not load." : rowsWithOverrides.length ? "No cases match this view." : user ? "No revenue cases in this workspace yet." : "Sign in to load live cases."}</strong><span>{casesQuery.isLoading ? "Pulling the latest recovery signals." : casesQuery.isError ? "Refresh to retry the connected source." : rowsWithOverrides.length ? "Try clearing a filter or broadening your search." : user ? "Cases will appear here as failed payments are detected." : "Your case ledger is protected behind operator access."}</span></div>{casesQuery.isError && <button type="button" onClick={() => void casesQuery.refetch()}>Retry</button>}</div></td></tr>}</tbody>
            </table>
          </div>
          <div className="cases-ledger-footer"><span>Showing <strong>{visibleRows.length}</strong> of <strong>{rowsWithOverrides.length}</strong> cases</span><span className="cases-footnote"><ShieldCheck size={13} aria-hidden="true" /> Selection is local until an action is confirmed</span></div>
        </section>
        <div className="cases-footer-note"><span><Sparkles size={14} aria-hidden="true" /> Probability scoring updates as payment signals arrive.</span><Link href="/app/intelligence">View failure intelligence <ArrowUpRight size={13} /></Link></div>
      </div>
    </main>
  </Shell>;
}
