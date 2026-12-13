import { Suspense, lazy } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "@/pages/Home";

const Dashboard = lazy(() => import("@/pages/Home").then((m) => ({ default: m.Dashboard })));
const AuthPage = lazy(() => import("@/pages/AuthPage"));
const ModulePage = lazy(() => import("@/pages/ModulePage"));
const PaymentsPage = lazy(() => import("@/pages/PaymentsPage"));
const RevenueCasesPage = lazy(() => import("@/pages/RevenueCasesPage"));
const CustomersPage = lazy(() => import("@/pages/CustomersPage").then((m) => ({ default: m.CustomersPage })));
const CustomerDetailPage = lazy(() => import("@/pages/CustomersPage").then((m) => ({ default: m.CustomerDetailPage })));
const RecoveryQueuePage = lazy(() => import("@/pages/RecoveryQueuePage"));
const IntelligencePage = lazy(() => import("@/pages/IntelligencePage"));
const AuditLogsPage = lazy(() => import("@/pages/AuditLogsPage"));
const CopilotPage = lazy(() => import("@/pages/CopilotPage"));
const AnalyticsPage = lazy(() => import("@/pages/AnalyticsPage"));
const IntegrationsPage = lazy(() => import("@/pages/IntegrationsPage"));
const WebhooksPage = lazy(() => import("@/pages/WebhooksPage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const NotFound = lazy(() => import("@/pages/NotFound"));

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#06070c] text-xs uppercase tracking-[0.2em] text-[#85879a]">
      Loading workspace...
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/dashboard"><Dashboard onBack={() => window.location.assign("/")} /></Route>
        <Route path="/app"><Dashboard onBack={() => window.location.assign("/")} /></Route>
        <Route path="/app/overview"><Dashboard onBack={() => window.location.assign("/")} /></Route>
        <Route path="/revenue-cases" component={RevenueCasesPage} />
        <Route path="/app/revenue-cases" component={RevenueCasesPage} />
        <Route path="/revenue-cases/:id"><ModulePage module="case-detail" /></Route>
        <Route path="/app/revenue-cases/:id"><ModulePage module="case-detail" /></Route>
        <Route path="/payments/:id"><PaymentsPage detail /></Route>
        <Route path="/app/payments/:id"><PaymentsPage detail /></Route>
        <Route path="/payments"><PaymentsPage /></Route>
        <Route path="/app/payments"><PaymentsPage /></Route>
        <Route path="/customers" component={CustomersPage} />
        <Route path="/app/customers" component={CustomersPage} />
        <Route path="/customers/:id" component={CustomerDetailPage} />
        <Route path="/app/customers/:id" component={CustomerDetailPage} />
        <Route path="/recovery-queue" component={RecoveryQueuePage} />
        <Route path="/app/recovery-queue" component={RecoveryQueuePage} />
        <Route path="/recovery-strategies"><ModulePage module="recovery-strategies" /></Route>
        <Route path="/app/recovery-strategies"><ModulePage module="recovery-strategies" /></Route>
        <Route path="/automation"><ModulePage module="automation" /></Route>
        <Route path="/app/automation"><ModulePage module="automation" /></Route>
        <Route path="/intelligence" component={IntelligencePage} />
        <Route path="/app/intelligence" component={IntelligencePage} />
        <Route path="/recovery-actions"><ModulePage module="actions" /></Route>
        <Route path="/app/recovery-actions"><ModulePage module="actions" /></Route>
        <Route path="/analytics" component={AnalyticsPage} />
        <Route path="/app/analytics" component={AnalyticsPage} />
        <Route path="/copilot" component={CopilotPage} />
        <Route path="/app/copilot" component={CopilotPage} />
        <Route path="/audit"><ModulePage module="audit" /></Route>
        <Route path="/audit-logs" component={AuditLogsPage} />
        <Route path="/app/audit-logs" component={AuditLogsPage} />
        <Route path="/webhooks" component={WebhooksPage} />
        <Route path="/app/webhooks" component={WebhooksPage} />
        <Route path="/integrations" component={IntegrationsPage} />
        <Route path="/app/integrations" component={IntegrationsPage} />
        <Route path="/team"><ModulePage module="team" /></Route>
        <Route path="/app/team"><ModulePage module="team" /></Route>
        <Route path="/settings" component={SettingsPage} />
        <Route path="/app/settings" component={SettingsPage} />
        <Route path="/forgot-password"><ModulePage module="forgot-password" /></Route>
        <Route path="/onboarding"><ModulePage module="onboarding" /></Route>
        <Route path="/register"><AuthPage mode="register" /></Route>
        <Route path="/login"><AuthPage mode="login" /></Route>
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="dark"><TooltipProvider><Toaster /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
