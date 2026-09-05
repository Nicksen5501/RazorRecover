import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  CircleCheck,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Database,
  Filter,
  Inbox,
  Landmark,
  LogOut,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  WalletCards,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import MagicRings from "@/components/MagicRings";
import { trpc } from "@/lib/trpc";
import { Logo } from "@/components/Logo";

const statuses = ["all", "successful", "failed", "pending", "refunded"] as const;
type PaymentStatus = Exclude<(typeof statuses)[number], "all">;
type PaymentFilter = (typeof statuses)[number];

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

const statusLabels: Record<PaymentFilter, string> = {
  all: "All",
  successful: "Successful",
  failed: "Failed",
  pending: "Pending",
  refunded: "Refunded",
};

const titleCase = (value: string | null | undefined) =>
  value ? value.replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase()) : "—";

const formatMoney = (cents: number, currency = "INR") => {
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  return `${symbol}${(cents / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
};

const formatDate = (value: Date | string | number) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

function StatusPill({ status }: { status: PaymentStatus }) {
  const StatusIcon = status === "successful" ? CircleCheck : status === "failed" ? XCircle : status === "refunded" ? Landmark : Clock3;
  return (
    <span className={`status-pill payment-status-${status}`}>
      <StatusIcon size={12} aria-hidden="true" />
      {titleCase(status)}
    </span>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();

  return (
    <div className="ops-shell payments-shell">
      <aside className="ops-rail" aria-label="Workspace navigation">
        <div className="ops-rail-brand">
          <Link href="/" aria-label="Return to RazorRecover home">
            <Logo />
          </Link>
        </div>
        <div className="ops-rail-label">Workspace</div>
        <nav className="ops-nav" aria-label="Workspace modules">
          {nav.slice(0, 10).map(([name, href, number]) => (
            <Link key={href} className={href === "/app/payments" ? "active" : ""} href={href} aria-current={href === "/app/payments" ? "page" : undefined}>
              <span aria-hidden="true">{number}</span>
              {name}
            </Link>
          ))}
        </nav>
        <div className="ops-rail-label mt-7">System</div>
        <nav className="ops-nav" aria-label="System modules">
          {nav.slice(10).map(([name, href, number]) => (
            <Link key={href} href={href}>
              <span aria-hidden="true">{number}</span>
              {name}
            </Link>
          ))}
        </nav>
        <div className="ops-rail-bottom">
          <div className="rail-status"><i aria-hidden="true" />{user ? `Signed in as ${user.name || "operator"}` : "Authentication required"}</div>
          <button onClick={logout} className="ops-signout" type="button"><LogOut size={14} aria-hidden="true" /> Sign out</button>
        </div>
      </aside>
      <div className="ops-content">
        <header className="ops-header">
          <Link className="back-hero" href="/app/overview">← Overview</Link>
          <div className="ops-header-right">
            <span className="payments-header-badge"><Activity size={13} aria-hidden="true" /> Payment operations</span>
            <div className="operator">
              <span aria-hidden="true">{(user?.name || "O").charAt(0)}</span>
              {user?.name || "Operator"}
            </div>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="payments-empty" role="status">
      <Inbox size={18} aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}

function PaymentList({ onSelect }: { onSelect: (id: number) => void }) {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<PaymentFilter>("all");
  const query = trpc.payments.list.useQuery(
    { search: search.trim() || undefined, status: status === "all" ? undefined : status },
    { enabled: Boolean(user) },
  );
  const rows = query.data ?? [];
  const resultLabel = useMemo(() => `${rows.length} ${rows.length === 1 ? "payment" : "payments"}`, [rows.length]);

  return (
    <section className="payments-ledger" aria-labelledby="payments-ledger-title">
      <div className="payments-ledger-heading">
        <div>
          <div className="panel-kicker">TRANSACTION LEDGER</div>
          <h2 id="payments-ledger-title">Payment activity</h2>
        </div>
        <span className="payments-result-count">{resultLabel}</span>
      </div>
      <div className="payments-toolbar">
        <label className="payments-search" htmlFor="payment-search">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Search payments by payment ID, order ID, or customer</span>
          <input
            id="payment-search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search ID, order, or customer"
            autoComplete="off"
          />
        </label>
        <div className="payments-filters" role="group" aria-label="Filter payments by status">
          <Filter size={14} aria-hidden="true" />
          {statuses.map(item => (
            <button
              key={item}
              type="button"
              onClick={() => setStatus(item)}
              className={status === item ? "selected" : ""}
              aria-pressed={status === item}
            >
              {statusLabels[item]}
            </button>
          ))}
        </div>
      </div>
      {query.isLoading ? (
        <Empty text="Loading payment operations…" />
      ) : query.isError ? (
        <div className="payments-empty payments-error" role="alert"><AlertCircle size={18} aria-hidden="true" /><span>Payments could not load. Refresh to retry.</span></div>
      ) : rows.length === 0 ? (
        <Empty text="No payments match the current view." />
      ) : (
        <div className="payments-table">
          <div className="payments-table-head">
            <span>Payment ID</span>
            <span>Order ID</span>
            <span>Customer</span>
            <span>Amount</span>
            <span>Currency</span>
            <span>Method</span>
            <span>Status</span>
            <span>Failure reason</span>
            <span>Created time</span>
            <span aria-hidden="true" />
          </div>
          <div className="payments-table-body">
            {rows.map(payment => (
              <button
                className="payment-row"
                key={payment.id}
                type="button"
                onClick={() => onSelect(payment.id)}
                aria-label={`Open payment ${payment.paymentId} details`}
              >
                <div><strong className="payment-id">{payment.paymentId}</strong></div>
                <div><strong>{payment.orderId}</strong></div>
                <div><strong>{payment.customerName}</strong><small>{payment.customerEmail}</small></div>
                <strong className="payment-amount">{formatMoney(payment.amount, payment.currency)}</strong>
                <strong className="payment-currency">{payment.currency}</strong>
                <span className="payment-method"><CreditCard size={13} aria-hidden="true" />{titleCase(payment.method)}</span>
                <span><StatusPill status={payment.status} /></span>
                <small className="payment-failure-reason">{payment.failureReason ? titleCase(payment.failureReason) : "No failure"}</small>
                <small className="payment-created">{formatDate(payment.createdAt)}</small>
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function PaymentDetail({ paymentId }: { paymentId: number }) {
  const { user } = useAuth();
  const detail = trpc.payments.detail.useQuery({ paymentId }, { enabled: Boolean(user) && Number.isFinite(paymentId) });

  if (detail.isLoading) return <main className="ops-main module-main payments-main"><div className="payments-content"><Empty text="Loading payment detail…" /></div></main>;
  if (detail.isError || !detail.data) return <main className="ops-main module-main payments-main"><div className="payments-content"><Empty text="Payment detail could not load." /></div></main>;

  const { payment, relatedCase, timeline, audit } = detail.data;
  const recoveryStatus = payment.recoveryStatus ? titleCase(payment.recoveryStatus) : "Not started";

  return (
    <main className="ops-main module-main payments-main">
      <MagicRings
        color="#b89cff"
        colorTwo="#6ee8d1"
        ringCount={6}
        speed={0.48}
        attenuation={13}
        lineThickness={1.5}
        baseRadius={0.33}
        radiusStep={0.09}
        scaleRate={0.08}
        opacity={0.72}
        noiseAmount={0.035}
        followMouse={false}
        clickBurst={false}
      />
      <div className="payments-content">
        <div className="payments-detail-topline">
          <Link className="payments-back-link" href="/app/payments"><ArrowLeft size={14} aria-hidden="true" /> Back to payments</Link>
          <span className="payments-detail-signal"><span aria-hidden="true" /> Read-only transaction view</span>
        </div>
        <div className="section-index"><Link href="/app/overview">Workspace</Link> / <Link href="/app/payments">Payments</Link> / {payment.paymentId}</div>
        <div className="payments-detail-heading">
          <div>
            <div className="ops-kicker"><span /> PAYMENT DETAIL</div>
            <h1>{payment.paymentId}</h1>
            <p>{payment.orderId} <span aria-hidden="true">·</span> Created {formatDate(payment.createdAt)}</p>
          </div>
          <StatusPill status={payment.status} />
        </div>
        <div className="payments-detail-summary" aria-label="Payment summary">
          <div><span>Amount</span><strong>{formatMoney(payment.amount, payment.currency)}</strong></div>
          <div><span>Customer</span><strong>{payment.customerName}</strong></div>
          <div><span>Payment state</span><strong>{titleCase(payment.status)}</strong></div>
          <div><span>Recovery state</span><strong>{recoveryStatus}</strong></div>
        </div>
        <div className="payments-detail-grid">
          <section className="payment-detail-card payment-information-card">
            <div className="panel-kicker">PAYMENT INFORMATION</div>
            <div className="detail-card-title"><WalletCards size={18} aria-hidden="true" /><h2>Transaction record</h2></div>
            <div className="detail-fields">
              <div><small>Payment ID</small><strong>{payment.paymentId}</strong></div>
              <div><small>Order ID</small><strong>{payment.orderId}</strong></div>
              <div><small>Amount</small><strong>{formatMoney(payment.amount, payment.currency)}</strong></div>
              <div><small>Currency</small><strong>{payment.currency}</strong></div>
              <div><small>Method</small><strong>{titleCase(payment.method)}</strong></div>
              <div><small>Created time</small><strong>{formatDate(payment.createdAt)}</strong></div>
            </div>
          </section>
          <section className="payment-detail-card payment-customer-card">
            <div className="panel-kicker">CUSTOMER INFORMATION</div>
            <div className="detail-card-title"><UserRound size={18} aria-hidden="true" /><h2>Account context</h2></div>
            <div className="customer-detail">
              <div className="customer-avatar" aria-hidden="true">{payment.customerName.charAt(0)}</div>
              <div><strong>{payment.customerName}</strong><span>{payment.customerEmail}</span><small>Order {payment.orderId}</small></div>
            </div>
          </section>
          <section className={`payment-detail-card payment-failure-card ${payment.status !== "failed" ? "is-clear" : ""}`}>
            <div className="panel-kicker">FAILURE INFORMATION</div>
            <div className="detail-card-title"><AlertCircle size={18} aria-hidden="true" /><h2>{payment.status === "failed" ? "Processor response" : "No failure recorded"}</h2></div>
            <div className="failure-callout">
              <strong>{payment.failureReason ? titleCase(payment.failureReason) : "Payment cleared successfully"}</strong>
              <span>{payment.failureReason ? "The payment remains linked to its recovery context for follow-up." : "This transaction has no processor failure reason attached."}</span>
            </div>
          </section>
          <section className="payment-detail-card payment-recovery-card">
            <div className="panel-kicker">RECOVERY STATUS</div>
            <div className="detail-card-title"><ShieldCheck size={18} aria-hidden="true" /><h2>Recovery posture</h2></div>
            <div className="recovery-detail">
              <div><strong>{recoveryStatus}</strong><span>{relatedCase ? `Related case #${relatedCase.id} · ${relatedCase.recoverability}% likely to recover` : "No related revenue case"}</span></div>
            </div>
            <div className="recovery-payment-row"><span>Recovery payment</span><strong>{payment.recoveryPayment || "Not captured"}</strong></div>
          </section>
          <section className="payment-detail-card payment-related-case-card">
            <div className="panel-kicker">RELATED REVENUE CASE</div>
            <div className="detail-card-title"><CircleDollarSign size={18} aria-hidden="true" /><h2>Recovery case context</h2></div>
            {relatedCase ? (
              <div className="related-case-detail">
                <div><span>Case</span><strong>#{relatedCase.id}</strong></div>
                <div><span>Decline reason</span><strong>{titleCase(relatedCase.declineReason)}</strong></div>
                <div><span>Recoverability</span><strong>{relatedCase.recoverability}%</strong></div>
                <div><span>Case status</span><strong>{titleCase(relatedCase.status)}</strong></div>
                <Link className="inline-link" href={`/app/revenue-cases/${relatedCase.id}`}>Open related revenue case <ChevronRight size={13} aria-hidden="true" /></Link>
              </div>
            ) : <Empty text="No related revenue case." />}
          </section>
          <section className="payment-detail-card payment-timeline-card">
            <div className="panel-kicker">TIMELINE</div>
            <div className="detail-card-title"><Clock3 size={18} aria-hidden="true" /><h2>Payment history</h2></div>
            <div className="payment-timeline">
              {timeline.map((event, index) => (
                <div key={`${event.label}-${index}`}>
                  <span>{index === 0 ? <CircleDollarSign size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}</span>
                  <div><strong>{event.label}</strong><small>{formatDate(event.createdAt)} · {titleCase(event.status)}</small></div>
                </div>
              ))}
            </div>
          </section>
          <section className="payment-detail-card payment-audit-card">
            <div className="panel-kicker">AUDIT EVENTS</div>
            <div className="detail-card-title"><Check size={18} aria-hidden="true" /><h2>Recorded activity</h2></div>
            {audit.length ? (
              <div className="payment-timeline">
                {audit.map(event => (
                  <div key={event.id}>
                    <span><Check size={13} aria-hidden="true" /></span>
                    <div><strong>{event.message}</strong><small>{formatDate(event.createdAt)} · {event.outcome || "recorded"}</small></div>
                  </div>
                ))}
              </div>
            ) : <Empty text="No audit events recorded for this payment." />}
          </section>
        </div>
      </div>
    </main>
  );
}

export default function PaymentsPage({ detail = false }: { detail?: boolean }) {
  const [location, navigate] = useLocation();
  const paymentId = Number(location.split("/").pop());

  return (
    <Shell>
      {detail ? <PaymentDetail paymentId={paymentId} /> : (
        <main className="ops-main module-main payments-main">
          <MagicRings
            color="#b89cff"
            colorTwo="#6ee8d1"
            ringCount={6}
            speed={0.48}
            attenuation={13}
            lineThickness={1.5}
            baseRadius={0.33}
            radiusStep={0.09}
            scaleRate={0.08}
            opacity={0.72}
            noiseAmount={0.035}
            followMouse={false}
            clickBurst={false}
          />
          <div className="payments-content">
            <div className="section-index"><Link href="/app/overview">Workspace</Link> / Payments · 02 / PAYMENTS</div>
            <div className="payments-hero">
              <div>
                <div className="ops-kicker"><span /> PAYMENT OPERATIONS · LIVE</div>
                <h1>Every payment.<br /><em>Clearly accounted.</em></h1>
                <p>Search the full payment ledger, understand every failure, and move from transaction to recovery context without losing the thread.</p>
              </div>
              <div className="payments-hero-orb" aria-hidden="true"><Sparkles size={19} /><span>LEDGER<br />ACTIVE</span></div>
            </div>
            <div className="payments-kpis" aria-label="Payment operations summary">
              <div><CircleDollarSign size={16} aria-hidden="true" /><small>Payment ledger</small><strong>Operational</strong></div>
              <div><Database size={16} aria-hidden="true" /><small>Search scope</small><strong>ID · Order · Customer</strong></div>
              <div><Activity size={16} aria-hidden="true" /><small>Detail context</small><strong>Recovery linked</strong></div>
            </div>
            <PaymentList onSelect={id => navigate(`/app/payments/${id}`)} />
          </div>
        </main>
      )}
    </Shell>
  );
}
