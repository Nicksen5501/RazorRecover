import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Activity, CalendarDays, ChevronDown, ChevronRight, FileSearch, Fingerprint, History, Search, ShieldCheck, UserRound, X } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import OperationsFrame from "@/components/OperationsFrame";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

const dateTimeLabel = (date: Date | string) => new Date(date).toLocaleString(undefined, { month: "short", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function AuditLogsPage() {
  const { user } = useAuth();
  const [caseId, setCaseId] = useState("");
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("");
  const [date, setDate] = useState<"" | "today" | "week" | "month">("");
  const [openId, setOpenId] = useState<number | null>(null);

  const allAuditQuery = useQuery({
    queryKey: ["auditLogsAll"],
    queryFn: () => api.getAuditLogs(),
    enabled: Boolean(user),
  });

  const auditQuery = useQuery({
    queryKey: ["auditLogs", caseId, actor, action, date],
    queryFn: () => api.getAuditLogs({
      caseId: caseId.trim() || undefined,
      actor: actor || undefined,
      action: action || undefined,
      date: date || undefined
    }),
    enabled: Boolean(user),
  });

  const logs = auditQuery.data ?? [];
  const allLogs = allAuditQuery.data ?? logs;

  const actorOptions = useMemo(() => Array.from(new Set(allLogs.map(log => log.actor))).filter(Boolean).sort(), [allLogs]);
  const actionOptions = useMemo(() => Array.from(new Set(allLogs.map(log => log.action))).filter(Boolean).sort(), [allLogs]);
  
  const hasFilters = Boolean(caseId || actor || action || date);
  const clearFilters = () => { setCaseId(""); setActor(""); setAction(""); setDate(""); };

  const dateLabel = date === "today" ? "Today" : date === "week" ? "Last 7 days" : date === "month" ? "Last 30 days" : "All dates";

  return <OperationsFrame title="Audit Logs" eyebrow="09 / COMPLIANCE + TRACEABILITY" visual="waves">
    <div className="audit-heading"><div><div className="ops-kicker"><span /> AUDIT LOGS · COMPLIANCE TRACEABILITY</div><h1>Know who did<br /><em>what, and why.</em></h1><p>A tamper-evident operational trail for recovery decisions, case movement, and every action taken inside the merchant workspace.</p></div><div className="audit-heading-seal" aria-hidden="true"><Fingerprint size={24} /><span>TRACE<br />SEALED</span></div></div>
    <div className="audit-kpis" aria-label="Audit summary"><div className="audit-kpi"><History size={16} aria-hidden="true" /><small>Visible events</small><strong>{logs.length}</strong><span>{hasFilters ? "Filtered trace" : "Merchant-scoped history"}</span></div><div className="audit-kpi audit-kpi-green"><ShieldCheck size={16} aria-hidden="true" /><small>Trace status</small><strong>Sealed</strong><span>Structured event history</span></div><div className="audit-kpi audit-kpi-blue"><UserRound size={16} aria-hidden="true" /><small>Actor filter</small><strong>{actor || "All"}</strong><span>Operator attribution</span></div><div className="audit-kpi audit-kpi-peach"><CalendarDays size={16} aria-hidden="true" /><small>Time range</small><strong>{dateLabel}</strong><span>UTC-aware range filter</span></div></div>
    {!user && <div className="queue-auth-note"><ShieldCheck size={16} aria-hidden="true" /> Sign in to load your merchant-scoped audit history.</div>}
    <section className="audit-panel" aria-labelledby="audit-ledger-title"><div className="audit-panel-head"><div><div className="panel-kicker">EVENT LEDGER</div><h2 id="audit-ledger-title">Every action, accounted for <span>{logs.length}</span></h2></div><span className="audit-sealed"><i /> hash-chain ready</span></div><div className="audit-filter-bar"><label className="audit-filter search"><Search size={14} aria-hidden="true" /><span className="sr-only">Filter by case</span><input value={caseId} onChange={event => setCaseId(event.target.value)} placeholder="Filter by case ID" /></label><label className="audit-filter"><span className="sr-only">Filter by actor</span><UserRound size={13} aria-hidden="true" /><select value={actor} onChange={event => setActor(event.target.value)}><option value="">All actors</option>{actorOptions.map(option => <option key={option} value={option}>{option}</option>)}</select></label><label className="audit-filter"><span className="sr-only">Filter by action</span><Activity size={13} aria-hidden="true" /><select value={action} onChange={event => setAction(event.target.value)}><option value="">All actions</option>{actionOptions.map(option => <option key={option} value={option}>{option}</option>)}</select></label><label className="audit-filter"><span className="sr-only">Filter by date</span><CalendarDays size={13} aria-hidden="true" /><select value={date} onChange={event => setDate(event.target.value as typeof date)}><option value="">All dates</option><option value="today">Today</option><option value="week">Last 7 days</option><option value="month">Last 30 days</option></select></label>{hasFilters && <button className="audit-clear" type="button" onClick={clearFilters}><X size={13} /> Clear</button>}</div><div className="audit-table-scroll"><table className="audit-table"><thead><tr><th>Log ID</th><th>Case ID</th><th>Actor</th><th>Action</th><th>Reason</th><th>Timestamp</th><th>Metadata</th><th aria-label="Expand metadata" /></tr></thead><tbody>{logs.map(log => <><tr className={openId === log.id ? "audit-row-open" : ""} key={log.id}><td><span className="audit-log-id">LOG-{String(log.id).padStart(5, "0")}</span></td><td><Link href={`/app/revenue-cases/${log.caseNumericId}`} className="audit-case-link">{log.caseId}</Link></td><td><span className="audit-actor">{log.actor}</span></td><td><span className="audit-action"><i />{log.action}</span></td><td><span className="audit-reason">{log.reason || "N/A"}</span></td><td><span className="audit-time">{dateTimeLabel(log.timestamp)}</span></td><td><span className="metadata-preview">{Object.keys(log.metadata).length ? `${Object.keys(log.metadata).length} fields` : "No metadata"}</span></td><td><button className="audit-expand" type="button" onClick={() => setOpenId(openId === log.id ? null : log.id)} aria-label={`${openId === log.id ? "Collapse" : "Expand"} metadata for LOG-${log.id}`} aria-expanded={openId === log.id}>{openId === log.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button></td></tr>{openId === log.id && <tr className="audit-metadata-row" key={`${log.id}-metadata`}><td colSpan={8}><div className="audit-metadata"><div><div className="panel-kicker">STRUCTURED METADATA</div><strong>LOG-{String(log.id).padStart(5, "0")} · {log.caseId}</strong></div><code>{JSON.stringify(log.metadata, null, 2)}</code></div></td></tr>}</>)}</tbody></table>{logs.length === 0 && <div className="audit-empty"><FileSearch size={19} aria-hidden="true" /><div><strong>{auditQuery.isLoading ? "Loading trace history…" : auditQuery.isError ? "Audit logs could not load." : hasFilters ? "No events match these filters." : "No audit events in this workspace yet."}</strong><span>{auditQuery.isLoading ? "Reading merchant-scoped recovery events." : auditQuery.isError ? "Refresh to retry the connected source." : "Actions and status changes will appear here as the workspace is used."}</span></div></div>}</div><div className="audit-panel-foot"><span>Showing <strong>{logs.length}</strong> trace events</span><span><ShieldCheck size={13} aria-hidden="true" /> Actor, reason, and metadata preserved</span></div></section>
    <div className="intelligence-footer"><span><Fingerprint size={14} aria-hidden="true" /> Compliance is a product surface, not an afterthought.</span><Link href="/app/intelligence">Back to intelligence <ChevronRight size={13} /></Link></div>
  </OperationsFrame>;
}
