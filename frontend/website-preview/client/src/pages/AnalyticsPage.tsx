import { useState, useMemo } from "react";
import { Activity, AlertCircle, ArrowUpRight, BarChart3, CalendarDays, CheckCircle2, Clock3, Coins, LineChart, Percent, RefreshCw, ShieldCheck, Target, TimerReset, TrendingDown, TrendingUp } from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import OperationsFrame from "@/components/OperationsFrame";

const money = (amount: number) => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase());

function EmptyState({ title = "No backend data available", detail = "This panel will populate once recovery events are connected." }: { title?: string; detail?: string }) {
  return <div className="analytics-empty"><AlertCircle size={16} /><div><strong>{title}</strong><span>{detail}</span></div></div>;
}

function MetricCard({ icon: Icon, label, value, detail, tone = "purple" }: { icon: typeof Coins; label: string; value: string; detail: string; tone?: string }) {
  return <div className={`analytics-metric analytics-${tone}`}><Icon size={16} /><small>{label}</small><strong>{value}</strong><span>{detail}</span></div>;
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const previewMode = typeof window !== "undefined" && sessionStorage.getItem("razorrecover-preview") === "1";
  const metrics = useQuery({ queryKey: ["dashboardStats"], queryFn: api.getDashboardStats, enabled: Boolean(user) && !previewMode });
  
  const [period, setPeriod] = useState<"day" | "week" | "month">("month");
  
  const data = metrics.data;
  
  const allTrend = data?.trend ?? [];
  const trend = useMemo(() => {
    const now = new Date();
    return allTrend.filter(item => {
      const itemDate = new Date(item.date);
      const diffTime = Math.abs(now.getTime() - itemDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
      if (period === "day") return diffDays <= 1;
      if (period === "week") return diffDays <= 7;
      return diffDays <= 30; // month
    });
  }, [allTrend, period]);

  const reasons = data?.declineReasons ?? [];
  const hasData = Boolean(data && data.totalCases > 0);
  const maxTrend = Math.max(...trend.map(item => item.amount), 1);
  const maxReason = Math.max(...reasons.map(item => item.amount), 1);
  const totalAttempts = data ? trend.length : 0;
  const recovered = data?.recovered ?? 0;
  const active = data?.activeCases ?? 0;

  return <OperationsFrame title="Analytics" eyebrow="13 / PERFORMANCE + REVENUE INTELLIGENCE" visual="waves"><div className="analytics-workspace"><div className="analytics-overlay" /><div className="analytics-content"><div className="ops-kicker"><span /> ANALYTICS · BACKEND PERFORMANCE WORKSPACE</div><div className="analytics-heading"><div><h1>See what is<br /><em>moving.</em></h1><p>Revenue, recovery, and failure signals in one operating view. Every metric below is sourced from the connected recovery backend.</p></div><div className="analytics-heading-orb" aria-hidden="true"><LineChart size={21} /><span>PERFORMANCE<br />SIGNAL</span></div></div>{!user && <div className="analytics-auth-note"><ShieldCheck size={15} /> Sign in to load merchant-scoped analytics. No chart uses fabricated production values.</div>}{metrics.isError && <div className="analytics-auth-note analytics-error"><RefreshCw size={15} /> Analytics could not load from the backend. Refresh to retry.</div>}<div className="analytics-metrics"><MetricCard icon={Coins} label="Revenue at risk" value={data ? money(data.atRisk) : "N/A"} detail={data ? `${active} active cases` : "Backend data required"} tone="peach" /><MetricCard icon={CheckCircle2} label="Revenue recovered" value={data ? money(recovered) : "N/A"} detail={data ? `${data.recoveryRate}% recovery rate` : "Backend data required"} tone="mint" /><MetricCard icon={Target} label="Expected recovery" value={data ? money(data.expectedRecovery) : "N/A"} detail={data ? "From backend expected_recovery" : "Backend data required"} tone="blue" /><MetricCard icon={Percent} label="Recovery rate" value={data ? `${data.recoveryRate}%` : "N/A"} detail={data ? `${data.totalCases} total cases` : "Backend data required"} tone="purple" /></div><div className="analytics-grid"><section className="analytics-panel analytics-revenue-panel"><div className="analytics-panel-head"><div><span className="panel-kicker">REVENUE ANALYTICS</span><h2>Recovery value over time</h2></div><TrendingUp size={17} /></div>{trend.length ? <div className="analytics-chart"><div className="analytics-bars">{trend.map((item, index) => <div className="analytics-bar-wrap" key={`${item.date}-${index}`}><div className="analytics-bar" style={{ height: `${Math.max(8, (item.amount / maxTrend) * 100)}%` }} title={`${money(item.amount)} · ${item.status}`}><i className={item.status === "RECOVERED" ? "is-recovered" : ""} /></div><small>{new Date(item.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</small></div>)}</div><div className="analytics-chart-legend"><span><i className="legend-recovered" /> Recovered / recorded case value</span><span><i className="legend-risk" /> At-risk case value</span></div></div> : <EmptyState title="No recovery trend yet" detail="Revenue-over-time charts appear after the backend records recovery cases." />}</section><section className="analytics-panel"><div className="analytics-panel-head"><div><span className="panel-kicker">RECOVERY ANALYTICS</span><h2>Attempts and outcomes</h2></div><Activity size={17} /></div><div className="analytics-facts"><div><span><RefreshCw size={13} /> Recovery attempts</span><strong>{data ? data.totalAttempts : "N/A"}</strong><small>Total attempts recorded on recovery cases</small></div><div><span><CheckCircle2 size={13} /> Successful recoveries</span><strong>{data ? data.recoveredCases : "N/A"}</strong><small>Cases marked RECOVERED</small></div><div><span><TrendingDown size={13} /> Failed recoveries</span><strong>{data ? data.failedCases : "N/A"}</strong><small>Cases not currently recovered</small></div><div><span><TimerReset size={13} /> Average attempts</span><strong>{data ? data.averageAttempts.toFixed(2) : "N/A"}</strong><small>Average attempts per case</small></div><div><span><Clock3 size={13} /> Average time to recovery</span><strong>N/A</strong><small>Awaiting recovery timestamps</small></div></div></section><section className="analytics-panel"><div className="analytics-panel-head"><div><span className="panel-kicker">FAILURE ANALYTICS</span><h2>Revenue leakage by reason</h2></div><TrendingDown size={17} /></div>{reasons.length ? <div className="analytics-reason-list">{reasons.slice(0, 6).map(item => <div key={item.reason}><div><span>{titleCase(item.reason)}</span><strong>{money(item.amount)}</strong></div><i><b style={{ width: `${(item.amount / maxReason) * 100}%` }} /></i><small>{item.count} {item.count === 1 ? "case" : "cases"}</small></div>)}</div> : <EmptyState title="No failure categories yet" detail="Failure reason and payment-method performance will appear from backend payment records." />}</section><section className="analytics-panel"><div className="analytics-panel-head"><div><span className="panel-kicker">TIME ANALYTICS</span><h2>Recovery by period</h2></div><CalendarDays size={17} /></div>{trend.length ? <div className="analytics-time-grid"><div><strong>{trend.filter(item => item.status === "RECOVERED").length}</strong><span>Recovered in period</span></div><div><strong>{trend.length}</strong><span>Days with signals ({period})</span></div><div><strong>{new Set(trend.map(item => new Date(item.date).toISOString().slice(0, 7))).size}</strong><span>Months represented</span></div></div> : <EmptyState title="No data in selected period" detail="Try a wider period (Month) or check that backend records have timestamps." />}<div className="analytics-period-links"><span onClick={() => setPeriod("day")} style={{ cursor: "pointer", fontWeight: period === "day" ? 700 : undefined, opacity: period === "day" ? 1 : 0.6 }}>Day <b>{allTrend.filter(t => Math.ceil(Math.abs(new Date().getTime() - new Date(t.date).getTime()) / (1000 * 60 * 60 * 24)) <= 1).length || "N/A"}</b></span><span onClick={() => setPeriod("week")} style={{ cursor: "pointer", fontWeight: period === "week" ? 700 : undefined, opacity: period === "week" ? 1 : 0.6 }}>Week <b>{allTrend.filter(t => Math.ceil(Math.abs(new Date().getTime() - new Date(t.date).getTime()) / (1000 * 60 * 60 * 24)) <= 7).length || "N/A"}</b></span><span onClick={() => setPeriod("month")} style={{ cursor: "pointer", fontWeight: period === "month" ? 700 : undefined, opacity: period === "month" ? 1 : 0.6 }}>Month <b>{allTrend.filter(t => Math.ceil(Math.abs(new Date().getTime() - new Date(t.date).getTime()) / (1000 * 60 * 60 * 24)) <= 30).length || "N/A"}</b></span></div></section></div><section className="analytics-funnel"><div className="analytics-panel-head"><div><span className="panel-kicker">PERFORMANCE</span><h2>Recovery funnel conversion</h2></div><ArrowUpRight size={17} /></div>{data ? <div className="funnel-steps"><div><span>Failed payments</span><strong>{data.totalCases}</strong><i style={{ width: "100%" }} /></div><div><span>Active recovery</span><strong>{data.activeCases}</strong><i style={{ width: `${data.totalCases ? (data.activeCases / data.totalCases) * 100 : 0}%` }} /></div><div><span>Recovered</span><strong>{data.recoveredCases}</strong><i style={{ width: `${data.totalCases ? (data.recoveredCases / data.totalCases) * 100 : 0}%` }} /></div></div> : <EmptyState title="Funnel waits for backend events" detail="Conversion stages will show here when the workspace has recovery cases." />}<div className="analytics-footer-links"><Link href="/app/intelligence">Open Intelligence <ArrowUpRight size={13} /></Link><Link href="/app/recovery-queue">Open Recovery Queue <ArrowUpRight size={13} /></Link></div></section><div className="intelligence-footer"><span><BarChart3 size={14} /> Production charts stay empty when backend data is unavailable.</span><Link href="/app/audit-logs">Trace analytics sources in Audit Logs <ArrowUpRight size={13} /></Link></div></div></div></OperationsFrame>;
}

