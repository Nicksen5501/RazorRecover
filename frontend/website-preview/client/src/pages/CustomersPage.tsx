import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { Activity, ArrowUpRight, Check, ChevronRight, CircleDollarSign, Clock3, CreditCard, FileWarning, Search, ShieldCheck, Sparkles, UserRound, X } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import OperationsFrame from "@/components/OperationsFrame";

const money = (amount: number) => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const dateLabel = (date: Date | string | null | undefined) => date ? new Date(date).toLocaleDateString(undefined, { month: "short", day: "2-digit", year: "numeric" }) : "—";
const dateTimeLabel = (date: Date | string | null | undefined) => date ? new Date(date).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase());

type StatusValue = string;

function StatusPill({ status }: { status: StatusValue }) {
  const normalized = (status || "NONE").toLowerCase();
  const className = normalized === "recovered" ? "status-recovered" : ["stopped", "expired", "none"].includes(normalized) ? "status-stopped" : normalized.includes("failed") ? "status-failed" : "status-awaiting";
  return <span className={`cases-status ${className}`}><i aria-hidden="true" />{status === "NONE" ? "No active case" : titleCase(status)}</span>;
}

function DataState({ loading, error, empty }: { loading: boolean; error: boolean; empty: string }) {
  return <div className="intelligence-empty"><Activity size={18} aria-hidden="true" /><div><strong>{loading ? "Loading live customer intelligence…" : error ? "Customer intelligence could not load." : empty}</strong><span>{loading ? "Aggregating payment, risk, and recovery signals." : error ? "Refresh to retry the connected source." : "Customers will appear as payment activity is recorded."}</span></div></div>;
}

function CustomerKpi({ icon: Icon, label, value, detail, accent }: { icon: typeof Activity; label: string; value: string; detail: string; accent: string }) {
  return <div className={`intelligence-kpi ${accent}`}><Icon size={16} aria-hidden="true" /><small>{label}</small><strong>{value}</strong><span>{detail}</span></div>;
}

export function CustomersPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const customerQuery = useQuery({ queryKey: ["customers", search.trim()], queryFn: () => api.getCustomers(search.trim() || undefined), enabled: Boolean(user) });
  const customers = customerQuery.data ?? [];
  const totals = useMemo(() => ({
    risk: customers.reduce((sum, customer) => sum + customer.revenueAtRisk, 0),
    recovered: customers.reduce((sum, customer) => sum + customer.revenueRecovered, 0),
    failed: customers.reduce((sum, customer) => sum + customer.failedPayments, 0),
  }), [customers]);

  return <OperationsFrame title="Customers" eyebrow="04 / CUSTOMER INTELLIGENCE">
    <div className="intelligence-heading"><div><div className="ops-kicker"><span /> CUSTOMER INTELLIGENCE · REVENUE LEAKAGE</div><h1>Know who is<br /><em>leaking revenue.</em></h1><p>Connect payment behavior to recovery outcomes and see where customer-level leakage is accumulating.</p></div><div className="intelligence-orb" aria-hidden="true"><UserRound size={20} /><span>CUSTOMER<br />SIGNAL</span></div></div>
    <div className="intelligence-kpis" aria-label="Customer intelligence summary">
      <CustomerKpi icon={UserRound} label="Customers" value={String(customers.length)} detail="Unique payment profiles" accent="lavender" />
      <CustomerKpi icon={CircleDollarSign} label="Revenue at risk" value={money(totals.risk)} detail="Outstanding exposure" accent="peach" />
      <CustomerKpi icon={Check} label="Revenue recovered" value={money(totals.recovered)} detail="Confirmed recovery" accent="mint" />
      <CustomerKpi icon={FileWarning} label="Failed payments" value={String(totals.failed)} detail="Signals requiring attention" accent="blue" />
    </div>
    <section className="intelligence-panel" aria-labelledby="customer-ledger-title">
      <div className="intelligence-panel-head"><div><div className="panel-kicker">CUSTOMER LEDGER</div><h2 id="customer-ledger-title">Every customer signal <span>{customers.length}</span></h2></div><span className="live-chip"><i /> Live view</span></div>
      <div className="intelligence-toolbar"><label className="intelligence-search" htmlFor="customer-search"><Search size={15} aria-hidden="true" /><span className="sr-only">Search customers</span><input id="customer-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search customer, email, or ID" autoComplete="off" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear customer search"><X size={13} /></button>}</label><span className="intelligence-toolbar-note"><ShieldCheck size={13} aria-hidden="true" /> Merchant-scoped data</span></div>
      <div className="intelligence-table-scroll"><table className="intelligence-table"><thead><tr><th>Customer ID</th><th>Name / email</th><th>Total payments</th><th>Failed payments</th><th>Revenue at risk</th><th>Revenue recovered</th><th>Recovery cases</th><th>Last payment</th><th>Recovery status</th><th aria-label="Open customer" /></tr></thead><tbody>{customers.map(customer => <tr key={customer.id}><td><Link className="intelligence-id" href={`/app/customers/${customer.id}`}>{customer.id}</Link></td><td><Link className="customer-cell" href={`/app/customers/${customer.id}`}><span className="customer-avatar"><UserRound size={14} aria-hidden="true" /></span><span><strong>{customer.name}</strong><small>{customer.email}</small></span></Link></td><td><strong>{customer.totalPayments}</strong></td><td><strong className={customer.failedPayments ? "value-warning" : ""}>{customer.failedPayments}</strong></td><td><strong className="value-risk">{money(customer.revenueAtRisk)}</strong></td><td><strong className="value-recovered">{money(customer.revenueRecovered)}</strong></td><td><span className="cases-count">{customer.recoveryCases}</span></td><td><span className="intelligence-date">{dateLabel(customer.lastPayment)}</span></td><td><StatusPill status={customer.recoveryStatus} /></td><td><Link className="row-arrow" href={`/app/customers/${customer.id}`} aria-label={`Open ${customer.name}`}><ChevronRight size={15} /></Link></td></tr>)}</tbody></table>{customers.length === 0 && <DataState loading={customerQuery.isLoading} error={customerQuery.isError} empty={user ? "No customer profiles in this workspace yet." : "Sign in to load customer intelligence."} />}</div>
      <div className="intelligence-panel-foot"><span>Showing <strong>{customers.length}</strong> customer profiles</span><span><Sparkles size={13} aria-hidden="true" /> Risk is calculated from active failed-payment cases</span></div>
    </section>
    <div className="intelligence-footer"><span><Activity size={14} aria-hidden="true" /> A customer view connects the payment to the decision.</span><Link href="/app/recovery-queue">Open recovery queue <ArrowUpRight size={13} /></Link></div>
  </OperationsFrame>;
}

function HistoryList({ title, items, empty }: { title: string; items: Array<{ id: number; message: string; outcome: string | null; createdAt: Date }>; empty: string }) {
  return <div className="history-panel"><div className="panel-kicker">{title}</div>{items.length ? <div className="history-list">{items.map(item => <div className="history-row" key={item.id}><span className="history-dot"><Check size={11} aria-hidden="true" /></span><div><strong>{item.message}</strong><small>{dateTimeLabel(item.createdAt)} · {item.outcome || "Recorded"}</small></div></div>)}</div> : <div className="history-empty"><Clock3 size={15} aria-hidden="true" />{empty}</div>}</div>;
}

export function CustomerDetailPage() {
  const { user } = useAuth();
  const [location] = useLocation();
  const customerId = location.split("/").filter(Boolean).pop() || "";
  const detailQuery = useQuery({ queryKey: ["customerDetail", customerId], queryFn: () => api.getCustomerDetail(customerId), enabled: Boolean(user && customerId) });
  const customer = detailQuery.data;
  if (!customer) {
    return <OperationsFrame title="Customer detail" eyebrow="04.1 / CUSTOMER DETAIL"><div className="intelligence-detail-state"><DataState loading={detailQuery.isLoading} error={detailQuery.isError} empty="Customer profile not found." /><Link className="secondary-button" href="/app/customers">← Back to customers</Link></div></OperationsFrame>;
  }

  return <OperationsFrame title="Customer detail" eyebrow="04.1 / CUSTOMER DETAIL">
    <div className="detail-back"><Link href="/app/customers">← Customer intelligence</Link><span>Customer ID · {customer.id}</span></div>
    <section className="customer-profile-hero"><div className="customer-profile-avatar"><UserRound size={25} aria-hidden="true" /></div><div className="customer-profile-copy"><div className="ops-kicker"><span /> CUSTOMER PROFILE · LIVE</div><h1>{customer.name}</h1><p>{customer.email} <span>·</span> {customer.id}</p></div><StatusPill status={customer.recoveryStatus} /></section>
    <div className="intelligence-kpis detail-kpis" aria-label="Customer financial summary"><CustomerKpi icon={Check} label="Total recovered" value={money(customer.totalRecovered)} detail="Confirmed customer recovery" accent="mint" /><CustomerKpi icon={CircleDollarSign} label="Outstanding risk" value={money(customer.outstandingRisk)} detail="Needs an operator decision" accent="peach" /><CustomerKpi icon={CreditCard} label="Total payments" value={String(customer.totalPayments)} detail={`${customer.failedPayments} failed payment${customer.failedPayments === 1 ? "" : "s"}`} accent="lavender" /><CustomerKpi icon={Activity} label="Recovery cases" value={String(customer.recoveryCases)} detail="Cases linked to this customer" accent="blue" /></div>
    <div className="customer-detail-grid">
      <section className="intelligence-panel detail-wide" aria-labelledby="payment-history-title"><div className="intelligence-panel-head"><div><div className="panel-kicker">PAYMENT HISTORY</div><h2 id="payment-history-title">The full payment trail</h2></div><span className="panel-count">{customer.payments.length} records</span></div><div className="intelligence-table-scroll"><table className="intelligence-table compact-table"><thead><tr><th>Payment</th><th>Amount</th><th>Status</th><th>Method</th><th>Date</th></tr></thead><tbody>{customer.payments.map(payment => <tr key={payment.id}><td><span className="intelligence-id">{payment.paymentId}</span></td><td><strong>{money(payment.amount)}</strong></td><td><span className={`payment-status ${payment.status}`}>{titleCase(payment.status)}</span></td><td>{payment.method}</td><td>{dateTimeLabel(payment.createdAt)}</td></tr>)}</tbody></table>{!customer.payments.length && <DataState loading={false} error={false} empty="No payment history is available." />}</div></section>
      <section className="detail-risk-card"><div className="panel-kicker">REVENUE LEAKAGE</div><h2>Where risk<br /><em>is accumulating.</em></h2><div className="risk-meter"><span style={{ width: `${Math.min(100, customer.totalPayments ? (customer.failedPayments / customer.totalPayments) * 100 : 0)}%` }} /></div><div className="risk-meter-copy"><span>Failed payment ratio</span><strong>{customer.totalPayments ? Math.round((customer.failedPayments / customer.totalPayments) * 100) : 0}%</strong></div><p>Review the failed payments and open cases below before the next recovery window closes.</p><Link className="secondary-button" href="/app/recovery-queue">Review queue <ArrowUpRight size={14} /></Link></section>
      <section className="intelligence-panel detail-half"><div className="intelligence-panel-head"><div><div className="panel-kicker">FAILED PAYMENTS</div><h2>What needs attention</h2></div><span className="panel-count">{customer.failedPaymentsHistory.length}</span></div>{customer.failedPaymentsHistory.length ? <div className="detail-list">{customer.failedPaymentsHistory.map(payment => <div className="detail-list-row" key={payment.id}><FileWarning size={15} aria-hidden="true" /><div><strong>{payment.paymentId}</strong><small>{titleCase(payment.failureReason || "Failure reason unavailable")}</small></div><b>{money(payment.amount)}</b></div>)}</div> : <div className="history-empty"><Check size={15} aria-hidden="true" /> No failed payments recorded.</div>}</section>
      <section className="intelligence-panel detail-half"><div className="intelligence-panel-head"><div><div className="panel-kicker">REVENUE CASES</div><h2>Recovery cases</h2></div><span className="panel-count">{customer.revenueCases.length}</span></div>{customer.revenueCases.length ? <div className="detail-list">{customer.revenueCases.map(recoveryCase => <div className="detail-list-row" key={recoveryCase.id}><ShieldCheck size={15} aria-hidden="true" /><div><strong>RC-{String(recoveryCase.id).padStart(5, "0")}</strong><small>{recoveryCase.recommendedAction}</small></div><div className="detail-list-value"><b>{money(recoveryCase.amount)}</b><StatusPill status={recoveryCase.status} /></div></div>)}</div> : <div className="history-empty"><ShieldCheck size={15} aria-hidden="true" /> No recovery cases linked.</div>}</section>
      <HistoryList title="RECOVERY HISTORY" items={customer.recoveryHistory} empty="Operator decisions will appear here." />
      <section className="history-panel timeline-panel"><div className="panel-kicker">TIMELINE</div>{customer.timeline.length ? <div className="customer-timeline">{customer.timeline.map(event => <div className="timeline-row" key={event.id}><span className={`timeline-icon ${event.type}`}><Activity size={13} aria-hidden="true" /></span><div><strong>{event.label}</strong><small>{dateTimeLabel(event.date)}{event.status ? ` · ${titleCase(event.status)}` : ""}</small></div>{event.amount !== undefined && <b>{money(event.amount)}</b>}</div>)}</div> : <div className="history-empty"><Clock3 size={15} aria-hidden="true" /> Timeline will appear with payment activity.</div>}</section>
    </div>
  </OperationsFrame>;
}
