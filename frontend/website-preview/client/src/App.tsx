import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import ModulePage from "@/pages/ModulePage";
import PaymentsPage from "@/pages/PaymentsPage";
import RevenueCasesPage from "@/pages/RevenueCasesPage";
import { CustomersPage, CustomerDetailPage } from "@/pages/CustomersPage";
import RecoveryQueuePage from "@/pages/RecoveryQueuePage";
import IntelligencePage from "@/pages/IntelligencePage";
import AuditLogsPage from "@/pages/AuditLogsPage";
import CopilotPage from "@/pages/CopilotPage";
import AnalyticsPage from "@/pages/AnalyticsPage";
import IntegrationsPage from "@/pages/IntegrationsPage";
import WebhooksPage from "@/pages/WebhooksPage";
import SettingsPage from "@/pages/SettingsPage";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home, { Dashboard } from "@/pages/Home";
import AuthPage from "@/pages/AuthPage";

function Router() {
  return <Switch>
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
  </Switch>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="dark"><TooltipProvider><Toaster /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
