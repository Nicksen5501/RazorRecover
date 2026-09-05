import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Activity, Bot, CircleDollarSign, Database, Gauge, Inbox, LogOut, Settings, Webhook } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import LaserFlow from "@/components/LaserFlow";
import GradientWaves from "@/components/GradientWaves";
import { Logo } from "@/components/Logo";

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

const icons = { Overview: Gauge, Payments: CircleDollarSign, "Revenue Cases": CircleDollarSign, Customers: Activity, "Recovery Queue": Inbox, Intelligence: Activity, Analytics: Activity, "AI Copilot": Bot, "Audit Logs": Activity, Webhooks: Webhook, Integrations: Database, Settings } as const;

export default function OperationsFrame({ title, eyebrow, children, visual = "laser" }: { title: string; eyebrow: string; children: ReactNode; visual?: "laser" | "audit" | "waves" | "none" }) {
  const { user, logout } = useAuth();
  const [location] = useLocation();
  return (
    <div className="ops-shell intelligence-shell">
      <aside className="ops-rail" aria-label="Workspace navigation">
        <div className="ops-rail-brand"><Link href="/" aria-label="Return to RazorRecover home"><Logo /></Link></div>
        <div className="ops-rail-label">Workspace</div>
        <nav className="ops-nav" aria-label="Workspace modules">
          {nav.slice(0, 10).map(([name, href, number]) => { const Icon = icons[name]; return <Link key={href} className={location === href ? "active" : ""} href={href}><span aria-hidden="true">{number}</span><Icon size={14} aria-hidden="true" />{name}</Link>; })}
        </nav>
        <div className="ops-rail-label mt-7">System</div>
        <nav className="ops-nav" aria-label="System modules">
          {nav.slice(10).map(([name, href, number]) => { const Icon = icons[name]; return <Link key={href} className={location === href ? "active" : ""} href={href}><span aria-hidden="true">{number}</span><Icon size={14} aria-hidden="true" />{name}</Link>; })}
        </nav>
        <div className="ops-rail-bottom"><div className="rail-status"><i aria-hidden="true" />{user ? `Signed in as ${user.name || "operator"}` : "Preview workspace"}</div><button onClick={logout} className="ops-signout" type="button"><LogOut size={14} aria-hidden="true" /> Sign out</button></div>
      </aside>
      <div className="ops-content">
        <header className="ops-header"><Link className="back-hero" href="/app/overview">← Overview</Link><div className="ops-header-right"><span className="cases-header-badge"><Activity size={13} aria-hidden="true" /> Recovery operations</span><div className="operator"><span aria-hidden="true">{(user?.name || "O").charAt(0)}</span>{user?.name || "Operator"}</div></div></header>
        <main className="ops-main intelligence-main">
          <div className={`cases-laser-layer ${visual === "audit" || visual === "waves" ? "audit-motion-layer" : ""}`} aria-hidden="true">{visual === "none" ? null : visual === "waves" ? <GradientWaves waveColor="#776cff" horizonColor="#11142b" crestColor="#f3b6ff" speed={0.34} opacity={0.95} /> : visual === "audit" ? <div className="audit-motion"><span className="audit-orbit audit-orbit-one" /><span className="audit-orbit audit-orbit-two" /><span className="audit-scanline" /><span className="audit-node audit-node-one" /><span className="audit-node audit-node-two" /><span className="audit-node audit-node-three" /></div> : <LaserFlow horizontalBeamOffset={0.05} verticalBeamOffset={-0.02} horizontalSizing={0.82} verticalSizing={3.2} wispSpeed={29} flowStrength={0.48} fogIntensity={0.34} fogScale={0.36} fogFallSpeed={0.28} decay={1.72} falloffStart={1.6} color="#aaa0ff" backgroundColor="#0d1023" />}</div>
          <div className="intelligence-content"><div className="section-index"><Link href="/app/overview">Workspace</Link> / {title} · {eyebrow}</div>{children}</div>
        </main>
      </div>
    </div>
  );
}
