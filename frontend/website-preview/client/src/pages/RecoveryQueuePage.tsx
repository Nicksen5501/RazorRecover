import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { AlertCircle, ArrowUpRight, Bot, Check, ChevronRight, Clock3, FileWarning, Inbox, PauseCircle, Play, ShieldCheck, Sparkles, StopCircle, TimerReset } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { api } from "@/lib/api";
import { trpc } from "@/lib/trpc";
import OperationsFrame from "@/components/OperationsFrame";

const money = (amount: number) => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, char => char.toUpperCase());
const ageLabel = (date: Date | string) => {
  const hours = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / (60 * 60 * 1000)));
  return hours < 1 ? "<1h" : hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d ${hours % 24}h`;
};
export const actionFor = (recommendation: string) => /remind|message/i.test(recommendation) ? "send_reminder" as const : /plan/i.test(recommendation) ? "offer_payment_plan" as const : /support|review/i.test(recommendation) ? "route_to_support" as const : "retry_payment" as const;

export type QueueCase = { id: number; customerName: string; amount: number; recoverability: number; recommendedAction: string; attempts: number; status: string; createdAt: Date; paymentId: string };
export type QueueAction = "view" | "execute" | "manual-review" | "stop";
export type QueueActionPayload =
  | { kind: "view"; href: string }
  | { kind: "execute"; input: { caseId: number; actionType: ReturnType<typeof actionFor> } }
  | { kind: "manual-review"; input: { caseId: number; status: "APPROVAL_REQUIRED" } }
  | { kind: "stop"; input: { caseId: number } };

export function buildQueueActionPayload(action: QueueAction, item: QueueCase): QueueActionPayload {
  if (action === "view") return { kind: "view", href: `/app/revenue-cases/${item.id}` };
  if (action === "execute") return { kind: "execute", input: { caseId: item.id, actionType: actionFor(item.recommendedAction) } };
  if (action === "manual-review") return { kind: "manual-review", input: { caseId: item.id, status: "APPROVAL_REQUIRED" } };
  return { kind: "stop", input: { caseId: item.id } };
}

const categoryMeta: Record<string, { eyebrow: string; icon: any; color: string; hint: string }> = {
  "high-priority": { eyebrow: "HIGH PRIORITY", icon: Sparkles, color: "queue-high", hint: "High probability / high-value cases." },
  standard: { eyebrow: "STANDARD", icon: Inbox, color: "queue-standard", hint: "Normal recoverable cases." },
  "manual-review": { eyebrow: "MANUAL REVIEW", icon: FileWarning, color: "queue-manual", hint: "Cases requiring merchant intervention." },
  waiting: { eyebrow: "WAITING", icon: TimerReset, color: "queue-waiting", hint: "Action sent and waiting for customer payment." },
  stopped: { eyebrow: "STOPPED", icon: StopCircle, color: "queue-stopped", hint: "Cases that cannot continue." },
};

function DataState({ loading, error }: { loading: boolean; error: boolean }) {
  return <div className="queue-empty"><Inbox size={18} /><div><strong>{loading ? "Loading recovery queue..." : error ? "Failed to load recovery queue." : "No cases in this queue."}</strong></div></div>;
}

function StatusPill({ status }: { status: string }) {
  const normalized = (status || "NONE").toLowerCase();
  const tone = normalized === "recovered" ? "status-recovered" : ["stopped", "expired"].includes(normalized) ? "status-stopped" : normalized.includes("failed") ? "status-failed" : "status-awaiting";
  return <span className={`cases-status ${tone}`}><i aria-hidden="true" />{titleCase(status || "NONE")}</span>;
}

function QueueRow({ item, onDone, onError }: { item: QueueCase; onDone: (message: string) => void; onError: (message: string) => void }) {
  const utils = trpc.useUtils();
  const queryClient = useQueryClient();
  const refreshQueue = () => {
    void queryClient.invalidateQueries({ queryKey: ["fastapiQueue"] });
    void utils.queue.list.invalidate();
    void utils.recovery.cases.invalidate();
  };
  const execute = trpc.recovery.executeAction.useMutation({ onSuccess: () => { onDone("Recovery action queued."); refreshQueue(); }, onError: error => onError(error.message) });
  const manualReview = trpc.recovery.updateStatus.useMutation({ onSuccess: () => { onDone("Case moved to manual review."); refreshQueue(); }, onError: error => onError(error.message) });
  const stop = trpc.recovery.stopRecovery.useMutation({ onSuccess: () => { onDone("Recovery stopped."); refreshQueue(); }, onError: error => onError(error.message) });
  return <div className="queue-case-row"><div className="queue-case-id"><span className="queue-case-mark"><ShieldCheck size={13} aria-hidden="true" /></span><div><Link href={`/app/revenue-cases/${item.id}`}>{`RC-${String(item.id).padStart(5, "0")}`}</Link><small>{item.paymentId}</small></div></div><div className="queue-case-customer"><strong>{item.customerName}</strong><small>{ageLabel(item.createdAt)} old</small></div><strong className="queue-case-amount">{money(item.amount)}</strong><div className="queue-case-probability"><strong>{item.recoverability}%</strong><i><b style={{ width: `${item.recoverability}%` }} /></i></div><span className="queue-case-action"><Bot size={12} aria-hidden="true" />{item.recommendedAction}</span><span className="queue-case-attempts">{item.attempts}</span><StatusPill status={item.status} /><span className="queue-case-age"><Clock3 size={12} aria-hidden="true" />{ageLabel(item.createdAt)}</span><div className="queue-case-actions"><Link className="queue-row-action" href={`/app/revenue-cases/${item.id}`} aria-label={`View case RC-${String(item.id).padStart(5, "0")}`}>View <ChevronRight size={12} /></Link>{!["STOPPED", "EXPIRED"].includes(item.status) && <button type="button" className="queue-row-action queue-execute" onClick={() => { const payload = buildQueueActionPayload("execute", item); if (payload.kind === "execute") execute.mutate(payload.input); }} disabled={execute.isPending}><Play size={12} /> Execute</button>}{!["STOPPED", "EXPIRED", "APPROVAL_REQUIRED"].includes(item.status) && <button type="button" className="queue-row-action" onClick={() => { const payload = buildQueueActionPayload("manual-review", item); if (payload.kind === "manual-review") manualReview.mutate(payload.input); }} disabled={manualReview.isPending}><PauseCircle size={12} /> Review</button>}{!["STOPPED", "EXPIRED"].includes(item.status) && <button type="button" className="queue-row-action queue-stop" onClick={() => { const payload = buildQueueActionPayload("stop", item); if (payload.kind === "stop") stop.mutate(payload.input); }} disabled={stop.isPending}><StopCircle size={12} /> Stop</button>}</div></div>;
}

export default function RecoveryQueuePage() {
  const { user } = useAuth();
  
  const queueQuery = useQuery({
    queryKey: ["fastapiQueue"],
    queryFn: async () => {
      const data = await api.getRecoveryQueue();

      const mapQueueItem = (item: any): QueueCase => ({
        id: item.id,
        customerName: item.customer_id || "Merchant Customer",
        amount: Number(item.amount || 0),
        recoverability: item.recovery_probability !== null && item.recovery_probability !== undefined
          ? Math.round(item.recovery_probability * 100)
          : 0,
        recommendedAction: item.recommended_action || "Review recovery",
        attempts: item.attempt_count || 0,
        status: item.status,
        createdAt: item.created_at ? new Date(item.created_at) : new Date(),
        paymentId: item.payment_id || `pay_RC_${item.id}`,
      });

      return [
        { key: "high-priority", label: "HIGH PRIORITY", cases: (data.HIGH_PRIORITY || []).map(mapQueueItem) },
        { key: "standard", label: "STANDARD", cases: (data.STANDARD || []).map(mapQueueItem) },
        { key: "manual-review", label: "MANUAL REVIEW", cases: (data.MANUAL_REVIEW || []).map(mapQueueItem) },
        { key: "waiting", label: "WAITING", cases: (data.WAITING || []).map(mapQueueItem) },
        { key: "stopped", label: "STOPPED", cases: (data.STOPPED || []).map(mapQueueItem) }
      ];
    },
    enabled: Boolean(user)
  });
  const categories = queueQuery.data ?? [];
  const total = categories.reduce((sum, category) => sum + category.cases.length, 0);
  const attention = useMemo(() => categories.filter(category => ["high-priority", "manual-review"].includes(category.key)).reduce((sum, category) => sum + category.cases.length, 0), [categories]);
  const notify = (message: string) => toast.success(message);
  const notifyError = (message: string) => toast.error(message);

  return <OperationsFrame title="Recovery Queue" eyebrow="05 / OPERATIONAL WORKSPACE">
    <div className="queue-heading"><div><div className="ops-kicker"><span /> RECOVERY QUEUE · OPERATOR WORKSPACE</div><h1>Move the<br /><em>recoverable.</em></h1><p>Five clear lanes for deciding what should happen next — without losing the context behind the case.</p></div><div className="queue-heading-orb" aria-hidden="true"><Inbox size={21} /><span>QUEUE<br />SIGNAL</span></div></div>
    <div className="queue-kpis" aria-label="Recovery queue summary"><div className="queue-kpi queue-kpi-purple"><Inbox size={16} aria-hidden="true" /><small>Open queue</small><strong>{total}</strong><span>Cases across all lanes</span></div><div className="queue-kpi queue-kpi-peach"><Sparkles size={16} aria-hidden="true" /><small>Needs attention</small><strong>{attention}</strong><span>High priority + review</span></div><div className="queue-kpi queue-kpi-blue"><Clock3 size={16} aria-hidden="true" /><small>Waiting</small><strong>{categories.find(category => category.key === "waiting")?.cases.length ?? 0}</strong><span>Customer response pending</span></div><div className="queue-kpi queue-kpi-mint"><Check size={16} aria-hidden="true" /><small>Safe controls</small><strong>4</strong><span>Bounded operator actions</span></div></div>
    <div className="queue-category-nav" aria-label="Queue categories">{categories.map(category => { const meta = categoryMeta[category.key] || { eyebrow: category.label, icon: Inbox, color: "queue-standard", hint: "" }; const Icon = meta.icon; return <a key={category.key} href={`#${category.key}`} className={meta.color}><Icon size={14} aria-hidden="true" /><span>{meta.eyebrow}</span><strong>{category.cases.length}</strong></a>; })}</div>
    {!user && <div className="queue-auth-note"><ShieldCheck size={16} aria-hidden="true" /> Sign in to load your merchant-scoped recovery queue.</div>}
    <div className="queue-workspace">{categories.map(category => { const meta = categoryMeta[category.key] || { eyebrow: category.label, icon: Inbox, color: "queue-standard", hint: "" }; const Icon = meta.icon; return <section className={`queue-category ${meta.color}`} id={category.key} key={category.key} aria-labelledby={`${category.key}-title`}><div className="queue-category-head"><div className="queue-category-title"><span className="queue-category-icon"><Icon size={16} aria-hidden="true" /></span><div><div className="panel-kicker">{meta.eyebrow}</div><h2 id={`${category.key}-title`}>{meta.hint}</h2></div></div><span className="queue-category-count">{category.cases.length} {category.cases.length === 1 ? "case" : "cases"}</span></div><div className="queue-table"><div className="queue-table-head"><span>Case ID</span><span>Customer</span><span>Amount</span><span>Probability</span><span>Recommended action</span><span>Attempts</span><span>Status</span><span>Age</span><span>Actions</span></div>{category.cases.length ? category.cases.map((item: any) => <QueueRow key={item.id} item={item} onDone={notify} onError={notifyError} />) : <DataState loading={queueQuery.isLoading} error={queueQuery.isError} />}</div></section>; })}</div>
    <div className="intelligence-footer"><span><Bot size={14} aria-hidden="true" /> Every action is logged, bounded, and scoped to the merchant workspace.</span><Link href="/app/revenue-cases">Open full revenue case ledger <ArrowUpRight size={13} /></Link></div>
  </OperationsFrame>;
}
