import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { api, setAuthToken } from "@/lib/api";
import { trpc } from "@/lib/trpc";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { Activity, ArrowLeft, BarChart3, Bot, ChevronRight, CircleDollarSign, Clock3, CreditCard, Database, FileSearch, Gauge, Inbox, LogOut, Settings, ShieldCheck, Webhook, Zap } from "lucide-react";
import { Logo } from "@/components/Logo";

const money = (amount: number) => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const label = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase());

const modules = [
  ["Overview", "/app/overview", Gauge, "01"], ["Payments", "/app/payments", CreditCard, "02"], ["Revenue Cases", "/app/revenue-cases", CircleDollarSign, "03"], ["Customers", "/app/customers", Activity, "04"], ["Recovery Queue", "/app/recovery-queue", Inbox, "05"], ["Intelligence", "/app/intelligence", Activity, "06"], ["Analytics", "/app/analytics", BarChart3, "07"], ["AI Copilot", "/app/copilot", Bot, "08"], ["Audit Logs", "/app/audit-logs", Clock3, "09"], ["Webhooks", "/app/webhooks", Webhook, "10"], ["Integrations", "/app/integrations", Database, "11"], ["Team & Access", "/app/team", ShieldCheck, "12"], ["Settings", "/app/settings", Settings, "13"],
] as const;

function Layout({ title, eyebrow, children }: { title: string; eyebrow: string; children: React.ReactNode }) { const { user, logout } = useAuth(); const [location, navigate] = useLocation(); const [search, setSearch] = useState(""); const [workspaceOpen, setWorkspaceOpen] = useState(false); const [profileOpen, setProfileOpen] = useState(false); const filtered = search.trim() ? modules.filter(([name]) => name.toLowerCase().includes(search.toLowerCase())) : []; return <div className="ops-shell"><aside className="ops-rail"><div className="ops-rail-brand"><Link href="/"><Logo /></Link></div><div className="ops-rail-label">Workspace</div><nav className="ops-nav">{modules.slice(0, 10).map(([name, href, Icon, number]) => <Link key={href} className={location === href ? "active" : ""} href={href}><span>{number}</span><Icon size={14} />{name}</Link>)}</nav><div className="ops-rail-label mt-7">System</div><nav className="ops-nav">{modules.slice(10).map(([name, href, Icon, number]) => <Link key={href} className={location === href ? "active" : ""} href={href}><span>{number}</span><Icon size={14} />{name}</Link>)}</nav><div className="ops-rail-bottom"><div className="rail-status"><i />{user ? `Signed in as ${user.name || "operator"}` : "Authentication required"}</div><button onClick={logout} className="ops-signout"><LogOut size={14} /> Sign out</button></div></aside><div className="ops-content"><header className="ops-header"><div className="workspace-select"><button className="back-hero" onClick={() => setWorkspaceOpen(!workspaceOpen)}>RazorRecover / {user?.name || "Workspace"} ▾</button>{workspaceOpen && <div className="workspace-menu"><strong>{user?.name || "Workspace"}</strong><span>Merchant workspace</span><span>Role: {user?.role || "operator"}</span></div>}</div><div className="topbar-tools"><label className="global-search"><Database size={14} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search modules" />{filtered.length > 0 && <div className="search-menu">{filtered.slice(0, 5).map(([name, href]) => <button key={href} onClick={() => { navigate(href); setSearch(""); }}>{name}</button>)}</div>}</label><Link className="topbar-link" href="/copilot"><Bot size={14} /> Copilot</Link><Link className="topbar-link" href="/notifications"><Inbox size={14} /> Notifications</Link><div className="profile-menu"><button className="topbar-link" onClick={() => setProfileOpen(!profileOpen)}><ShieldCheck size={14} /> {user?.name || "Operator"} ▾</button>{profileOpen && <div className="workspace-menu"><strong>{user?.name || "Operator"}</strong><span>Role: {user?.role || "operator"}</span><button onClick={logout}>Sign out</button></div>}</div></div></header><main className="ops-main module-main"><div className="section-index"><Link href="/app">Workspace</Link> / <Link href={location.includes("revenue-cases") ? "/app/revenue-cases" : "/app/overview"}>{location.includes("revenue-cases") ? "Revenue Cases" : "Overview"}</Link> / {title} · {eyebrow}</div><div className="section-heading module-heading"><div><div className="ops-kicker"><span /> RAZORRECOVER / OPERATIONAL MODULE</div><h1>{title}</h1></div></div>{children}</main></div></div>; }
function DataState({ loading, error, empty = "No backend data available for this module yet." }: { loading?: boolean; error?: boolean; empty?: string }) { if (loading) return <div className="dark-card"><div className="empty-state">Loading backend data…</div></div>; if (error) return <div className="dark-card"><div className="empty-state">Backend endpoint unavailable. This page is ready for connection.</div></div>; return <div className="dark-card"><div className="empty-state">{empty}</div></div>; }
function AuthGate() { return <div className="dark-card"><div className="empty-state"><ShieldCheck size={19} /><span>Sign in to access merchant workspace.</span><button className="primary-button" onClick={() => startLogin()}>Sign in</button></div></div>; }
function ForgotPasswordForm() { const [email, setEmail] = useState(""); const [message, setMessage] = useState(""); return <div className="entry-surface flex min-h-screen items-center justify-center px-6"><div className="entry-card max-w-lg"><div className="entry-kicker"><ShieldCheck size={13} /> ACCOUNT RECOVERY</div><h1 className="entry-title mt-5">Reset your<br /><em>access.</em></h1><div className="mt-8 space-y-3"><input className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none" type="email" placeholder="Work email" value={email} onChange={event => setEmail(event.target.value)} /><button className="entry-button w-full" onClick={() => setMessage(email ? "Password resets are handled by your administrator; automated reset email is not configured." : "Enter your work email.")}>Request password help <ChevronRight size={17} /></button>{message && <p className="text-sm text-[#6f7084]">{message}</p>}<Link href="/login" className="text-sm text-[#6f7084]">Back to login</Link></div></div></div>; }
function SetupForm() { const [step, setStep] = useState(1); const [message, setMessage] = useState(""); return <div className="entry-surface flex min-h-screen items-center justify-center px-6"><div className="entry-card max-w-lg"><div className="entry-kicker"><ShieldCheck size={13} /> ONBOARDING · STEP {step} / 4</div><h1 className="entry-title mt-5">Shape your<br /><em>recovery system.</em></h1><div className="mt-8 space-y-3">{step === 1 && <><input className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none" placeholder="Business name" /><input className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none" placeholder="Business type" /><input className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none" placeholder="Monthly payment volume" /></>}{step === 2 && <div className="case-facts"><div><small>Razorpay Account</small><strong>N/A</strong></div><div><small>API connection</small><strong>Not connected</strong></div><div><small>Webhook health</small><strong>N/A</strong></div></div>}{step === 3 && <><input className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none" placeholder="Minimum recoverable amount" /><input className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none" placeholder="Maximum recovery attempts" /><label className="flex items-center gap-2 text-sm text-[#6f7084]"><input type="checkbox" /> Automatic recovery enabled</label></>}{step === 4 && <div className="intelligence-callout"><Zap size={14} />Your recovery system is ready to connect to the merchant workspace.</div>}<button className="entry-button w-full" onClick={() => step < 4 ? setStep(step + 1) : setMessage("Setup saved. Continue to Overview when the backend is connected.")}>{step < 4 ? "Continue" : "Go to Overview"} <ChevronRight size={17} /></button>{message && <p className="text-sm text-[#6f7084]">{message}</p>}</div></div></div>; }
function AuthForm({ register }: { register: boolean }) {
  const [, navigate] = useLocation();
  const [form, setForm] = useState({ username: "", name: "", email: "", password: "", confirmPassword: "" });
  const [message, setMessage] = useState("");

  return (
    <div className="entry-surface flex min-h-screen items-center justify-center px-6">
      <div className="entry-card max-w-lg">
        <div className="entry-kicker">
          <ShieldCheck size={13} /> {register ? "MERCHANT REGISTRATION" : "PRIVATE OPERATOR ACCESS"}
        </div>
        <h1 className="entry-title mt-5">
          {register ? (
            <>Build your<br /><em>recovery surface.</em></>
          ) : (
            <>Return to<br /><em>the signal.</em></>
          )}
        </h1>
        <div className="mt-8 space-y-3">
          {register && (
            <>
              <input
                className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none"
                placeholder="Username"
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
              />
            </>
          )}
          <input
            className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none"
            type={register ? "email" : "text"}
            placeholder={register ? "Email" : "Email or Username"}
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
          <input
            className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none"
            type="password"
            placeholder="Password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
          />
          {register && (
            <input
              className="w-full rounded-xl border border-black/10 bg-white/70 p-3 text-sm outline-none"
              type="password"
              placeholder="Confirm password"
              value={form.confirmPassword}
              onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })}
            />
          )}
          <button
            className="entry-button w-full"
            onClick={async () => {
              if (register) {
                const u = form.username.trim();
                if (!u || u.length < 3 || u.length > 50) {
                  setMessage("Username must be between 3 and 50 characters.");
                  return;
                }
                if (form.password !== form.confirmPassword) {
                  setMessage("Passwords do not match.");
                  return;
                }
              }
              try {
                const result = register
                  ? await api.signup({ username: form.username, email: form.email, password: form.password, confirmPassword: form.confirmPassword })
                  : await api.login({ username_or_email: form.email, password: form.password });

                const token = "access_token" in result ? result.access_token : undefined;
                if (token) {
                  setAuthToken(token);
                }
                sessionStorage.removeItem("razorrecover-preview");
                setMessage("Authentication successful! Redirecting...");
                setTimeout(() => window.location.assign("/app/overview"), 300);
              } catch (err: any) {
                setMessage(err.message || "Authentication request failed.");
              }
            }}
          >
            {register ? "Create account" : "Log in"} <ChevronRight size={17} />
          </button>
          {message && <p className="text-sm text-[#6f7084]">{message}</p>}
        </div>
      </div>
    </div>
  );
}

export default function ModulePage({ module }: { module: string }) { const { user, loading } = useAuth(); const [location] = useLocation(); const [copilotInput, setCopilotInput] = useState(""); const [copilotAnswer, setCopilotAnswer] = useState(""); const metrics = useQuery({ queryKey: ["dashboardStats"], queryFn: api.getDashboardStats, enabled: Boolean(user) }); const cases = trpc.recovery.cases.useQuery({}, { enabled: Boolean(user) }); const routeCaseId = Number(location.split("/").pop()); const detail = trpc.recovery.detail.useQuery({ caseId: routeCaseId }, { enabled: Boolean(user) && (module === "case-detail" || module === "customer-detail") && Number.isFinite(routeCaseId) }); const [remoteState, setRemoteState] = useState<{ loading: boolean; error: boolean; items: Record<string, unknown>[] }>({ loading: false, error: false, items: [] });   const titleMap: Record<string, [string, string]> = { "case-detail": ["Case detail", "03.1 / CASE DETAIL"], "customer-detail": ["Customer detail", "04.1 / CUSTOMER DETAIL"], payments: ["Payments", "02 / PAYMENTS"], cases: ["Revenue cases", "03 / REVENUE CASES"], customers: ["Customers", "04 / CUSTOMERS"], queue: ["Recovery queue", "05 / RECOVERY QUEUE"], "recovery-strategies": ["Recovery strategies", "06 / RECOVERY STRATEGIES"], automation: ["Automation", "07 / AUTOMATION"], intelligence: ["Failure intelligence", "08 / INTELLIGENCE"], analytics: ["Analytics", "09 / ANALYTICS"], copilot: ["AI copilot", "10 / AI COPILOT"], actions: ["Recovery actions", "11 / RECOVERY ACTIONS"], audit: ["Audit logs", "12 / AUDIT LOGS"], webhooks: ["Webhooks", "13 / WEBHOOKS"], notifications: ["Notifications", "14 / NOTIFICATIONS"], integrations: ["Integrations", "15 / INTEGRATIONS"], team: ["Team & access", "16 / TEAM & ACCESS"], settings: ["Settings", "17 / SETTINGS"], "forgot-password": ["Forgot password", "AUTH / FORGOT PASSWORD"], onboarding: ["Onboarding", "SETUP / ONBOARDING"] }; const [title, eyebrow] = titleMap[module] || ["Merchant workspace", "01 / OVERVIEW"];
  useEffect(() => { if (!loading && !user && module !== "settings") return; if (!user) return; const load = async () => { const endpoint = module === "cases" ? api.getRevenueCases : module === "queue" ? api.getRecoveryQueue : module === "audit" ? api.getAuditLogs : module === "webhooks" ? api.getWebhooks : undefined; if (!endpoint) return; setRemoteState({ loading: true, error: false, items: [] }); try {     const data = await endpoint();
    const list = Array.isArray(data)
      ? data
      : data && typeof data === "object"
        ? Object.values(data).flat().filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        : [];
    setRemoteState({ loading: false, error: false, items: list }); } catch { setRemoteState({ loading: false, error: true, items: [] }); } }; void load(); }, [module, loading, user]);
  if (module === "register") return <AuthForm register />; if (module === "login") return <AuthForm register={false} />; if (module === "forgot-password") return <ForgotPasswordForm />; if (module === "onboarding") return <SetupForm />; if (loading) return <div className="entry-surface flex min-h-screen items-center justify-center"><Activity className="animate-spin" /></div>; if (!user) return <Layout title={title} eyebrow={eyebrow}><AuthGate /></Layout>;
  const dashboard = module === "overview"; const metricCards = <div className="metrics-grid"><div className="metric-card"><div className="metric-label">Revenue at risk</div><div className="metric-value">{metrics.data ? money(metrics.data.atRisk) : "N/A"}</div><div className="metric-detail">Backend dashboard stats</div></div><div className="metric-card"><div className="metric-label">Expected recovery</div><div className="metric-value">{metrics.data ? money(metrics.data.expectedRecovery) : "N/A"}</div><div className="metric-detail">Derived from current cases</div></div><div className="metric-card"><div className="metric-label">Recovered revenue</div><div className="metric-value">{metrics.data ? money(metrics.data.recovered) : "N/A"}</div><div className="metric-detail">Confirmed outcomes</div></div><div className="metric-card"><div className="metric-label">Recovery rate</div><div className="metric-value">{metrics.data ? `${metrics.data.recoveryRate}%` : "N/A"}</div><div className="metric-detail">Live backend value</div></div></div>;
  let content: React.ReactNode = metricCards;
  if (dashboard) content = <>{metricCards}<div className="split-grid mt-4"><div className="purple-card"><div className="panel-kicker">RECOVERY VELOCITY</div><h2>Revenue movement</h2><p>Use the main overview to monitor backend-driven recovery performance.</p></div><div className="dark-card"><div className="panel-kicker">RECENT ACTIVITY</div><h2>Live recovery signals</h2><DataState empty={cases.data?.length ? `${cases.data.length} cases currently visible in your workspace.` : "No recovery cases available."} /></div></div></>;
  if (module === "customer-detail") { const item = detail.data?.caseItem; content = <div className="dark-card"><div className="panel-kicker">CUSTOMER PROFILE / BACKEND SOURCE OF TRUTH</div>{detail.isLoading ? <DataState loading /> : detail.isError ? <DataState error /> : item ? <><div className="case-summary"><div><h3>{item.customerName}</h3><p>{item.customerEmail}</p></div><div className="case-value"><b>{money(item.amount)}</b><span>{item.recoverability}% recoverability</span></div></div><div className="case-facts"><div><small>Payment history</small><strong>{item.paymentId}</strong></div><div><small>Failed payment</small><strong>{label(item.declineReason)}</strong></div><div><small>Recovery status</small><strong>{label(item.status)}</strong></div></div><div className="intelligence-callout"><FileSearch size={14} />Customer payment and recovery history are sourced from the detail endpoint.</div></> : <DataState empty="No customer profile available." />}</div>; }
  if (["payments", "customers"].includes(module)) content = <div className="dark-card"><div className="panel-head"><div><div className="panel-kicker">BACKEND CONNECTED VIEW</div><h2>{module === "payments" ? "Payment operations" : "Customer intelligence"}</h2></div></div>{cases.isLoading ? <DataState loading /> : cases.isError ? <DataState error /> : cases.data?.length ? <div className="queue-list">{cases.data.map(item => <Link className="queue-row" key={item.id} href={module === "customers" ? `/customers/${item.id}` : `/revenue-cases/${item.id}`}><span className="queue-number">{String(item.id).padStart(2, "0")}</span><div className="queue-info"><strong>{module === "payments" ? item.paymentId : item.customerName}</strong><span>{module === "payments" ? `${item.customerName} · ${label(item.status)}` : `${item.customerEmail} · ${label(item.status)}`}</span></div><div className="queue-money"><b>{money(item.amount)}</b><small>{module === "payments" ? label(item.declineReason) : `${item.recoverability}% recoverability`}</small></div><ChevronRight size={15} /></Link>)}</div> : <DataState empty={`No ${module === "payments" ? "payments" : "customers"} available.`} />}</div>;
  if (["cases", "queue"].includes(module)) content = <><div className="dark-card"><div className="panel-head"><div><div className="panel-kicker">BACKEND CONNECTED VIEW</div><h2>{module === "cases" ? "All revenue cases" : "Prioritized recovery queue"}</h2></div></div>{remoteState.loading ? <DataState loading /> : remoteState.error ? <DataState error /> : remoteState.items.length ? <div className="queue-list">{remoteState.items.map((item, index) => <div className="queue-row" key={String(item.id ?? index)}><span className="queue-number">{String(item.id ?? index + 1).padStart(2, "0")}</span><div className="queue-info"><strong>{String(item.customerName ?? item.caseId ?? item.customer_id ?? "Case")}</strong><span>{String(item.status ?? "STATUS N/A")} · {String(item.declineReason ?? item.recommendedAction ?? item.recommended_action ?? "Backend record")}</span></div><div className="queue-money"><b>{item.amount ? money(Number(item.amount)) : "N/A"}</b></div></div>)}</div> : <DataState empty="No recovery cases available." />}</div></>;
  if (module === "case-detail") { const item = detail.data?.caseItem; content = <div className="dark-card"><div className="panel-kicker">CASE OVERVIEW / BACKEND SOURCE OF TRUTH</div>{detail.isLoading ? <DataState loading /> : detail.isError ? <DataState error /> : item ? <><div className="case-summary"><div><h3>{item.customerName}</h3><p>{item.customerEmail} · {item.paymentId}</p></div><div className="case-value"><b>{money(item.amount)}</b><span>{item.recoverability}% probability</span></div></div><div className="case-facts"><div><small>Status</small><strong>{label(item.status)}</strong></div><div><small>Failure</small><strong>{label(item.declineReason)}</strong></div><div><small>Recommendation</small><strong>{item.recommendedAction}</strong></div></div><div className="intelligence-callout"><FileSearch size={14} />Recovery timeline and audit history are sourced from the case detail endpoint.</div></> : <DataState empty="No case details available." />}</div>; }
  if (["recovery-strategies", "automation", "intelligence", "analytics", "actions", "audit", "webhooks", "notifications", "integrations", "team", "settings"].includes(module)) content = <><div className="dark-card"><div className="panel-kicker">{module === "settings" ? "SAFE SYSTEM INFORMATION" : "BACKEND-DRIVEN MODULE"}</div><h2>{module === "settings" ? "Merchant configuration" : title}</h2><p className="module-copy">{module === "recovery-strategies" ? "Configure bounded recovery policies and review the strategy adapter state." : module === "automation" ? "Review automation readiness, triggers, and stopping rules without exposing provider credentials." : module === "notifications" ? "Monitor recovery, webhook, review, and system notifications through the notification adapter." : module === "integrations" ? "Review Razorpay and future integration connection status through the secure adapter layer." : module === "team" ? "Manage team-access structure and role readiness through the isolated access adapter." : "This module uses the available backend contract and shows N/A or an empty state where the corresponding FastAPI endpoint is not yet connected."}</p>{module === "settings" ? <div className="case-facts"><div><small>Backend status</small><strong>N/A</strong></div><div><small>Razorpay integration</small><strong>N/A</strong></div><div><small>Secrets</small><strong>Never exposed</strong></div></div> : module === "intelligence" ? <div className="case-facts"><div><small>Total failed payments</small><strong>{metrics.data?.totalCases ?? "N/A"}</strong></div><div><small>Recoverable cases</small><strong>{metrics.data?.activeCases ?? "N/A"}</strong></div><div><small>Expected recovery</small><strong>{metrics.data ? money(metrics.data.expectedRecovery) : "N/A"}</strong></div></div> : module === "analytics" ? <>{metricCards}<DataState empty="Historical analytics are not available from the current backend contract." /></> : module === "actions" ? <>{cases.data?.length ? <div className="queue-list">{cases.data.map(item => <div className="queue-row" key={item.id}><div className="queue-info"><strong>{item.customerName}</strong><span>{label(item.status)} · {item.recommendedAction}</span></div><span className={`status-pill ${item.status === "RECOVERED" ? "text-[#9df0c4] bg-[#9df0c4]/10" : "text-[#ffcc8d] bg-[#ffcc8d]/10"}`}>{label(item.status)}</span></div>)}</div> : <DataState empty="No recovery actions available." />}</> : <DataState loading={remoteState.loading} error={remoteState.error} empty="No backend records available." />}</div></>;
  if (module === "copilot") content = <div className="dark-card copilot-card"><div className="panel-kicker">FASTAPI COPILOT BRIDGE</div><h2>Ask the recovery system.</h2><p className="module-copy">Questions are sent only to the centralized backend API. No provider keys are stored in the frontend.</p><div className="copilot-form"><input value={copilotInput} onChange={event => setCopilotInput(event.target.value)} placeholder="How much revenue have we recovered?" /><button className="primary-button" onClick={async () => { try { const result = await api.askCopilot(copilotInput); setCopilotAnswer(result.answer || "No answer returned."); } catch { setCopilotAnswer("Copilot endpoint is not available yet."); } }}>Ask Copilot</button></div>{copilotAnswer && <div className="intelligence-callout"><Bot size={15} />{copilotAnswer}</div>}</div>;
  return <Layout title={title} eyebrow={eyebrow}>{content}<div className="module-footer"><Link href="/dashboard"><ArrowLeft size={14} /> Return to overview</Link></div></Layout>;
}
