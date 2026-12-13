import { useMemo } from "react";
import { Link } from "wouter";
import { Activity, AlertTriangle, ArrowRight, ArrowUpRight, BarChart3, BrainCircuit, Check, ChevronRight, CircleDollarSign, Clock3, CreditCard, Network, Radar, ShieldAlert, Sparkles, Target, TrendingUp } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import OperationsFrame from "@/components/OperationsFrame";

type IntelligenceBucket = { label: string; count: number; amount: number; share: number };

const money = (amount: number) => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const dateLabel = (date: Date | string) => new Date(date).toLocaleDateString(undefined, { month: "short", day: "2-digit" });
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase());
const caseLabel = (id: number) => `RC-${String(id).padStart(5, "0")}`;

function MetricCard({ icon: Icon, label, value, detail, tone }: { icon: typeof Activity; label: string; value: string; detail: string; tone: string }) {
  return <div className={`intelligence-kpi ${tone}`}><Icon size={16} aria-hidden="true" /><small>{label}</small><strong>{value}</strong><span>{detail}</span></div>;
}

function EmptyLine({ text = "No backend signals available yet." }: { text?: string }) {
  return <div className="intelligence-subempty"><Activity size={14} aria-hidden="true" />{text}</div>;
}

function BucketList({ buckets, compact = false }: { buckets: IntelligenceBucket[]; compact?: boolean }) {
  const max = Math.max(...buckets.map(bucket => bucket.amount), 1);
  return buckets.length ? <div className={`signal-bucket-list ${compact ? "compact" : ""}`}>{buckets.slice(0, compact ? 4 : 6).map(bucket => <div className="signal-bucket" key={bucket.label}><div className="signal-bucket-top"><span title={bucket.label}>{bucket.label}</span><b>{bucket.count}</b></div><div className="signal-bucket-bar"><i style={{ width: `${Math.max(6, (bucket.amount / max) * 100)}%` }} /></div><small>{money(bucket.amount)} · {bucket.share}% of failures</small></div>)}</div> : <EmptyLine />;
}

function SignalPanel({ label, title, icon: Icon, buckets, tone }: { label: string; title: string; icon: typeof Activity; buckets: IntelligenceBucket[]; tone: string }) {
  return <section className={`intelligence-panel signal-panel ${tone}`}><div className="signal-panel-head"><div><div className="panel-kicker">{label}</div><h2>{title}</h2></div><Icon size={18} aria-hidden="true" /></div><BucketList buckets={buckets} /></section>;
}

function StatusLine({ label, value, detail, tone }: { label: string; value: string; detail: string; tone: string }) {
  return <div className="intent-line"><span className={`intent-dot ${tone}`}><i /></span><div><strong>{label}</strong><small>{detail}</small></div><b>{value}</b></div>;
}

export default function IntelligencePage() {
  const { user } = useAuth();
  
  const reportQuery = useQuery({ queryKey: ["intelligenceReport"], queryFn: () => api.getRevenueCases(), enabled: Boolean(user) });

  const report = useMemo(() => {
    if (!reportQuery.data) return null;
    const cases = (reportQuery.data as any[]).map(item => ({
      id: item.id,
      paymentId: item.payment_id || item.original_payment_id || "",
      customerName: item.customer_id || "Customer",
      amount: item.amount,
      declineReason: item.failure_reason || "Unknown",
      status: item.status,
      recoverability: item.recovery_probability ? item.recovery_probability * 100 : 0,
      recommendedAction: item.recommended_action || "NONE",
      createdAt: new Date(item.created_at),
    }));

    const percentShare = (count: number, total: number) => total ? Math.round((count / total) * 100) : 0;
    const bucketsFrom = (items: any[], getKey: (item: any) => string, getAmount: (item: any) => number): IntelligenceBucket[] => {
      const grouped = new Map<string, { count: number; amount: number }>();
      for (const item of items) {
        const key = getKey(item);
        const current = grouped.get(key) || { count: 0, amount: 0 };
        current.count += 1;
        current.amount += getAmount(item);
        grouped.set(key, current);
      }
      return Array.from(grouped.entries()).map(([label, value]) => ({ label, ...value, share: percentShare(value.count, items.length) })).sort((left, right) => right.amount - left.amount || right.count - left.count);
    };

    const amountRange = (amount: number) => amount < 25000 ? "₹0–25K" : amount <= 75000 ? "₹25–75K" : "₹75K+";
    const timeRange = (date: Date, referenceDate: Date = new Date()) => {
      const age = Math.max(0, referenceDate.getTime() - date.getTime());
      const day = 24 * 60 * 60 * 1000;
      return age < day ? "Last 24h" : age < 7 * day ? "1–7 days" : age < 30 * day ? "8–30 days" : "30+ days";
    };
    
    const failureRows = cases.map(item => ({ customerName: item.customerName, amount: item.amount, failureReason: item.declineReason, createdAt: item.createdAt }));
    
    const customerCounts = new Map<string, number>();
    for (const row of failureRows) customerCounts.set(row.customerName, (customerCounts.get(row.customerName) || 0) + 1);
    const byFrequencyRows = Array.from(customerCounts.entries()).flatMap(([customer, count]) => Array.from({ length: count }, () => ({ customer, count, amount: failureRows.filter(row => row.customerName === customer).reduce((sum, row) => sum + row.amount, 0) / count })));
    const frequencyRange = (count: number) => count === 1 ? "1 failure" : count <= 3 ? "2–3 failures" : "4+ failures";

    const byReason = bucketsFrom(failureRows, row => titleCase(row.failureReason), row => row.amount);
    const byPaymentMethod = bucketsFrom(failureRows, () => "Razorpay (Method Unspecified)", row => row.amount);
    const byAmountRange = bucketsFrom(failureRows, row => amountRange(row.amount), row => row.amount);
    const byCustomer = bucketsFrom(failureRows, row => row.customerName, row => row.amount);
    const byTime = bucketsFrom(failureRows, row => timeRange(row.createdAt), row => row.amount);
    const byFrequency = bucketsFrom(byFrequencyRows, row => frequencyRange(row.count), row => row.amount);

    const highIntent = cases.filter(item => item.recoverability >= 80).sort((left, right) => right.recoverability - left.recoverability || right.amount - left.amount);
    const lowIntent = cases.filter(item => item.recoverability < 60).sort((left, right) => left.recoverability - right.recoverability || right.amount - left.amount);
    const isClosed = (status: string) => ["RECOVERED", "STOPPED", "EXPIRED"].includes(status);
    const bestOpportunities = [...cases].filter(item => !isClosed(item.status)).sort((left, right) => right.amount * right.recoverability - left.amount * left.recoverability).slice(0, 6);
    
    const riskSignals = [
      { label: "Repeated customer failures", detail: "Customers with more than one failed payment.", count: byFrequencyRows.filter(item => item.count > 1).length, amount: byFrequencyRows.filter(item => item.count > 1).reduce((sum, item) => sum + item.amount, 0) },
      { label: "High-value exposure", detail: "Failed payments above ₹75K.", count: failureRows.filter(row => row.amount > 75000).length, amount: failureRows.filter(row => row.amount > 75000).reduce((sum, row) => sum + row.amount, 0) },
      { label: "Low-intent cases", detail: "Recovery probability below 60%.", count: lowIntent.length, amount: lowIntent.reduce((sum, item) => sum + item.amount, 0) },
    ].filter(signal => signal.count > 0);

    const probabilityDistribution = bucketsFrom(cases, item => item.recoverability >= 80 ? "80–100%" : item.recoverability >= 60 ? "60–79%" : item.recoverability >= 40 ? "40–59%" : "0–39%", item => item.amount);

    const statusCount = (statuses: string[]) => cases.filter(item => statuses.includes(item.status)).length;
    const flow = [
      { id: "payment", label: "Payment", detail: "Payment signal received", count: cases.length },
      { id: "failure", label: "Failure", detail: "Authorization or gateway failure", count: cases.length },
      { id: "score", label: "Score", detail: "Probability model evaluates intent", count: cases.length },
      { id: "decision", label: "Decision", detail: "Policy selects the next safe step", count: statusCount(["RECOMMENDED", "APPROVAL_REQUIRED", "ACTION_QUEUED", "ACTION_SENT", "AWAITING_PAYMENT"]) },
      { id: "action", label: "Recommended action", detail: "Operator or automation is queued", count: statusCount(["ACTION_QUEUED", "ACTION_SENT"]) },
      { id: "recovery", label: "Recovery", detail: "Payment recovered or case closed", count: statusCount(["RECOVERED"]) },
    ];

    const explanations = bestOpportunities.map(item => ({
      caseId: item.id,
      customer: item.customerName,
      score: Math.round(item.recoverability),
      reason: item.declineReason,
      action: item.recommendedAction,
      explanation: `${Math.round(item.recoverability)}% recovery probability because ${titleCase(item.declineReason)} is paired with a ${amountRange(item.amount)} payment signal. The engine recommends “${item.recommendedAction}” while the case is ${titleCase(item.status)}.`
    }));

    return {
      failureIntelligence: { byReason, byPaymentMethod, byAmountRange, byCustomer, byTime, byFrequency },
      recoveryIntelligence: { highIntent, lowIntent, riskSignals, bestOpportunities, probabilityDistribution },
      decisionEngine: { flow, explanations }
    };
  }, [reportQuery.data]);

  const failure = report?.failureIntelligence;
  const recovery = report?.recoveryIntelligence;
  const engine = report?.decisionEngine;
  const totalFailureAmount = useMemo(() => failure?.byReason.reduce((sum, bucket) => sum + bucket.amount, 0) || 0, [failure]);
  const totalCases = engine?.flow.find(step => step.id === "score")?.count || 0;

  return <OperationsFrame title="Intelligence" eyebrow="06 / FAILURE + RECOVERY INTELLIGENCE" visual="laser">
    <div className="intelligence-heading intelligence-hero"><div><div className="ops-kicker"><span /> INTELLIGENCE · PATTERN TO DECISION</div><h1>Find the signal<br /><em>inside failure.</em></h1><p>Turn failed payments into an explainable operating system: understand the pattern, isolate the opportunity, and see why the engine recommends the next move.</p></div><div className="intelligence-orb intelligence-orb-large" aria-hidden="true"><Radar size={22} /><span>PAYMENT<br />SIGNAL</span></div></div>
    <div className="intelligence-kpis intelligence-kpis-5" aria-label="Intelligence summary"><MetricCard icon={CircleDollarSign} label="Failure exposure" value={money(totalFailureAmount)} detail="Failed payment amount" tone="peach" /><MetricCard icon={BrainCircuit} label="Cases scored" value={String(totalCases)} detail="Probability model coverage" tone="lavender" /><MetricCard icon={Target} label="High-intent" value={String(recovery?.highIntent.length || 0)} detail="80% probability and above" tone="mint" /><MetricCard icon={AlertTriangle} label="Risk signals" value={String(recovery?.riskSignals.length || 0)} detail="Patterns worth reviewing" tone="blue" /><MetricCard icon={TrendingUp} label="Opportunities" value={String(recovery?.bestOpportunities.length || 0)} detail="Highest expected value" tone="lavender" /></div>
    {!user && <div className="queue-auth-note intelligence-auth-note"><ShieldAlert size={16} aria-hidden="true" /> Sign in to load merchant-scoped intelligence signals.</div>}

    <section className="intelligence-section"><div className="section-intro"><div><div className="ops-kicker"><span /> FAILURE INTELLIGENCE</div><h2>Where revenue leakage<br /><em>starts.</em></h2></div><p>Break the failure surface into the dimensions that change the recovery decision — not just a single decline count.</p></div><div className="signal-grid"><SignalPanel label="01 / FAILURE REASON" title="Why payments fail" icon={AlertTriangle} buckets={failure?.byReason || []} tone="signal-peach" /><SignalPanel label="02 / PAYMENT METHOD" title="Which rail is fragile" icon={CreditCard} buckets={failure?.byPaymentMethod || []} tone="signal-blue" /><SignalPanel label="03 / AMOUNT RANGE" title="Where value concentrates" icon={CircleDollarSign} buckets={failure?.byAmountRange || []} tone="signal-lavender" /><SignalPanel label="04 / CUSTOMER" title="Who is leaking" icon={Activity} buckets={failure?.byCustomer || []} tone="signal-mint" /><SignalPanel label="05 / TIME" title="When it happens" icon={Clock3} buckets={failure?.byTime || []} tone="signal-blue" /><SignalPanel label="06 / FREQUENCY" title="How often it repeats" icon={BarChart3} buckets={failure?.byFrequency || []} tone="signal-peach" /></div></section>

    <section className="intelligence-section recovery-section"><div className="section-intro"><div><div className="ops-kicker"><span /> RECOVERY INTELLIGENCE</div><h2>Read intent<br /><em>before action.</em></h2></div><p>Probability is useful when it is paired with value, customer context, and the friction of the recommended next step.</p></div><div className="recovery-intelligence-grid"><section className="intelligence-panel intent-panel"><div className="signal-panel-head"><div><div className="panel-kicker">INTENT SEGMENTS</div><h2>High-intent vs low-intent</h2></div><Sparkles size={18} aria-hidden="true" /></div><div className="intent-lines"><StatusLine label="High-intent cases" value={String(recovery?.highIntent.length || 0)} detail="Probability ≥ 80%" tone="mint" /><StatusLine label="Low-intent cases" value={String(recovery?.lowIntent.length || 0)} detail="Probability < 60%" tone="peach" /><StatusLine label="Unresolved signals" value={String((recovery?.highIntent.length || 0) + (recovery?.lowIntent.length || 0))} detail="Cases with a confidence edge" tone="lavender" /></div><div className="intelligence-callout"><Sparkles size={14} aria-hidden="true" /> High intent is not permission to automate; it is a reason to make the next action precise.</div></section><section className="intelligence-panel opportunity-panel"><div className="signal-panel-head"><div><div className="panel-kicker">BEST OPPORTUNITIES</div><h2>Expected value, ranked</h2></div><Target size={18} aria-hidden="true" /></div>{recovery?.bestOpportunities.length ? <div className="opportunity-list">{recovery.bestOpportunities.slice(0, 5).map(item => <Link href={`/app/revenue-cases/${item.id}`} className="opportunity-row" key={item.id}><span className="opportunity-rank">{String(recovery.bestOpportunities.indexOf(item) + 1).padStart(2, "0")}</span><div><strong>{item.customerName}</strong><small>{caseLabel(item.id)} · {item.recommendedAction}</small></div><div className="opportunity-score"><b>{item.recoverability}%</b><small>{money(item.amount)}</small></div><ChevronRight size={14} aria-hidden="true" /></Link>)}</div> : <EmptyLine text={reportQuery.isLoading ? "Ranking opportunity signals…" : "No open recovery opportunities yet."} />}</section><section className="intelligence-panel risk-panel"><div className="signal-panel-head"><div><div className="panel-kicker">RISK SIGNALS</div><h2>What deserves review</h2></div><ShieldAlert size={18} aria-hidden="true" /></div>{recovery?.riskSignals.length ? <div className="risk-signal-list">{recovery.riskSignals.map(signal => <div className="risk-signal-row" key={signal.label}><span><AlertTriangle size={13} aria-hidden="true" /></span><div><strong>{signal.label}</strong><small>{signal.detail}</small></div><b>{signal.count}</b><em>{money(signal.amount)}</em></div>)}</div> : <EmptyLine text={reportQuery.isLoading ? "Scanning for risk patterns…" : "No elevated risk signals detected."} />}</section><section className="intelligence-panel probability-panel"><div className="signal-panel-head"><div><div className="panel-kicker">PROBABILITY DISTRIBUTION</div><h2>Confidence across cases</h2></div><Network size={18} aria-hidden="true" /></div><BucketList buckets={recovery?.probabilityDistribution || []} compact /></section></div></section>

    <section className="intelligence-section engine-section"><div className="section-intro"><div><div className="ops-kicker"><span /> DECISION ENGINE</div><h2>From event<br /><em>to explanation.</em></h2></div><p>Every recommendation should be traceable. Follow the engine’s path from the original payment signal to a bounded recovery outcome.</p></div><div className="engine-flow-panel intelligence-panel"><div className="engine-flow">{(engine?.flow || [{ id: "payment", label: "Payment", detail: "Payment signal received", count: 0 }, { id: "failure", label: "Failure", detail: "Authorization or gateway failure", count: 0 }, { id: "score", label: "Score", detail: "Probability model evaluates intent", count: 0 }, { id: "decision", label: "Decision", detail: "Policy selects the next safe step", count: 0 }, { id: "action", label: "Recommended action", detail: "Operator or automation is queued", count: 0 }, { id: "recovery", label: "Recovery", detail: "Payment recovered or case closed", count: 0 }]).map((step, index, steps) => <div className="engine-step-wrap" key={step.id}><div className={`engine-step engine-${step.id}`}><span className="engine-step-index">0{index + 1}</span><span className="engine-step-icon">{index === 0 ? <CreditCard size={16} /> : index === 1 ? <AlertTriangle size={16} /> : index === 2 ? <BrainCircuit size={16} /> : index === 3 ? <Network size={16} /> : index === 4 ? <Sparkles size={16} /> : <Check size={16} />}</span><strong>{step.label}</strong><small>{step.detail}</small><b>{step.count}</b></div>{index < steps.length - 1 && <ArrowRight className="engine-arrow" size={17} aria-hidden="true" />}</div>)}</div><div className="engine-explanations"><div className="panel-kicker">DECISION EXPLANATIONS</div>{engine?.explanations.length ? engine.explanations.map(explanation => <div className="explanation-row" key={explanation.caseId}><span className="explanation-score">{explanation.score}%</span><div><strong>{caseLabel(explanation.caseId)} · {explanation.customer}</strong><small>{explanation.explanation}</small></div><Link href={`/app/revenue-cases/${explanation.caseId}`} aria-label={`Open ${caseLabel(explanation.caseId)}`}><ArrowUpRight size={14} /></Link></div>) : <EmptyLine text={reportQuery.isLoading ? "Generating decision explanations…" : "Decision explanations will appear when scored cases are available."} />}</div></div></section>
    <div className="intelligence-footer"><span><BrainCircuit size={14} aria-hidden="true" /> Intelligence is the layer between raw failure and safe action.</span><Link href="/app/audit-logs">Trace decisions in audit logs <ArrowUpRight size={13} /></Link></div>
  </OperationsFrame>;
}
