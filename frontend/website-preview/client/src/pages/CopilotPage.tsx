import { useState } from "react";
import { Activity, ArrowUpRight, BarChart3, Bot, BrainCircuit, ChevronRight, CircleDollarSign, Clock3, Loader2, MessageSquare, Send, Sparkles, Target, Users } from "lucide-react";
import { Link } from "wouter";
import { Streamdown } from "streamdown";
import GhostFibers from "@/components/GhostFibers";
import { useAuth } from "@/_core/hooks/useAuth";
import { Logo } from "@/components/Logo";
import { api } from "@/lib/api";

type CopilotResponse = { answer: string; relatedCases: Array<{ id: number; customerName: string; amount: number; reason: string; score: number }>; relatedAnalytics: Array<{ label: string; value: string; detail: string }> };

const prompts = ["How much revenue have we recovered?", "Which cases should I prioritize?", "Why is recovery rate dropping?", "Show me high-value failed payments.", "Why was Case #7 recommended for recovery?", "How many customers are currently waiting for recovery?"];
const initialContent: CopilotResponse = { answer: "I'm ready to help with your recovery operations. Ask me a question below.", relatedCases: [], relatedAnalytics: [] };

export default function CopilotPage() {
  const { user } = useAuth();
  const [input, setInput] = useState("");
  const [answer, setAnswer] = useState<CopilotResponse | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const ask = async (question = input) => {
    const message = question.trim();
    if (!message || loading) return;
    setInput(""); setLoading(true); setHistory(current => [...current, message]);
    try {
      const response = await api.askCopilot(message);
      if (!response.success || !response.answer) throw new Error("Copilot unavailable");
      setAnswer({ answer: response.answer, relatedCases: response.relatedCases || [], relatedAnalytics: response.relatedAnalytics || [] } as CopilotResponse);
    } catch (e: any) { setAnswer({ answer: e.message || "Failed to connect to Copilot.", relatedCases: [], relatedAnalytics: [] }); }
    finally { setLoading(false); }
  };

  const current = answer ?? initialContent;
  return <div className="copilot-shell">
    <GhostFibers className="copilot-fibers" lineColor="#211955" glowColor="#5047c7" speed={.16} scale={2.15} rotationSpeed={.22} layers={5} />
    <div className="copilot-scrim" />
    <aside className="copilot-rail"><Link href="/app/overview" className="copilot-brand"><Logo /></Link><div className="copilot-rail-label">Copilot workspace</div><div className="copilot-context-card"><span className="copilot-live-dot" />{user ? "Merchant context loaded" : "Preview context"}<strong>{user?.name || "Operator workspace"}</strong><small>{user ? "Live recovery signals" : "Sign in for connected data"}</small></div><div className="copilot-rail-label">Recent questions</div><div className="copilot-history">{history.length ? history.slice(-6).reverse().map((item, index) => <button key={`${item}-${index}`} onClick={() => ask(item)}><MessageSquare size={13} />{item}</button>) : <span className="copilot-history-empty">Ask about revenue, cases, intent, or risk. Your thread will appear here.</span>}</div><div className="copilot-rail-footer"><Link href="/app/intelligence"><BrainCircuit size={14} />Open Intelligence <ChevronRight size={13} /></Link><Link href="/app/audit-logs"><Activity size={14} />Trace in Audit Logs <ChevronRight size={13} /></Link></div></aside>
    <main className="copilot-main"><header className="copilot-topbar"><Link href="/app/overview">← Overview</Link><span className="copilot-topbar-status"><i /> Recovery operations / AI Copilot</span><span className="copilot-operator">{user?.name || "Operator"}</span></header><div className="copilot-content"><div className="copilot-eyebrow"><span /> 08 / RECOVERY OPERATIONS COPILOT</div><div className="copilot-heading"><div><h1>RazorRecover<br /><em>Copilot.</em></h1><p>Ask the recovery system what to do next. Copilot connects payment failure signals, case priorities, and revenue context into an explainable answer.</p></div><div className="copilot-orb"><Bot size={25} /><span>RECOVERY<br />CONTEXT</span></div></div><div className="copilot-grid"><section className="copilot-chat-card"><div className="copilot-card-head"><div><span className="panel-kicker">AI RESPONSE</span><h2>What do you need to know?</h2></div><span className="copilot-context-pill"><span /> Context: {user ? "Live workspace" : "Preview"}</span></div><div className="copilot-answer"><div className="copilot-avatar"><Bot size={17} /></div><div><span className="copilot-answer-label">RazorRecover Copilot</span><div className="text-sm leading-relaxed">{loading ? <p><Loader2 className="spin" size={15} /> Reading recovery signals…</p> : <Streamdown>{current.answer}</Streamdown>}</div></div></div><div className="copilot-compose"><input value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === "Enter") ask(); }} placeholder="Ask about your recovery operation…" /><button onClick={() => ask()} disabled={loading || !input.trim()} aria-label="Send question"><Send size={16} /></button></div><div className="copilot-suggestions"><span>Suggested questions</span>{prompts.slice(0, 4).map(prompt => <button key={prompt} onClick={() => ask(prompt)}><Sparkles size={12} />{prompt}</button>)}</div></section><aside className="copilot-side-stack"><section className="copilot-side-card"><div className="copilot-side-title"><span className="panel-kicker">CONTEXT INDICATOR</span><Target size={16} /></div><div className="context-meter"><i style={{ width: user ? "78%" : "18%" }} /></div><div className="context-meta"><strong>{user ? "78%" : "18%"} context coverage</strong><span>{user ? "Cases + intelligence + audit" : "Preview only"}</span></div><p>Answers are grounded in recovery cases, payment history, intelligence signals, and decision traces.</p></section><section className="copilot-side-card"><div className="copilot-side-title"><span className="panel-kicker">RELATED ANALYTICS</span><BarChart3 size={16} /></div><div className="copilot-analytics">{current.relatedAnalytics.map(item => <div key={item.label}><span>{item.label}</span><strong>{item.value}</strong><small>{item.detail}</small></div>)}</div><Link href="/app/intelligence" className="copilot-side-link">View Intelligence <ArrowUpRight size={13} /></Link></section></aside><section className="copilot-related"><div className="copilot-related-head"><div><span className="panel-kicker">RELATED CASES</span><h2>Cases behind the answer</h2></div><Link href="/app/revenue-cases">View all cases <ArrowUpRight size={13} /></Link></div>{current.relatedCases.length ? <div className="copilot-case-list">{current.relatedCases.map(item => <Link href={`/app/revenue-cases/${item.id}`} key={item.id} className="copilot-case"><span className="copilot-case-icon"><CircleDollarSign size={15} /></span><div><strong>{item.customerName}</strong><small>RC-{String(item.id).padStart(5, "0")} · {item.reason}</small></div><span className="copilot-case-score">{item.score}%<small>intent</small></span><span className="copilot-case-amount">₹{item.amount.toLocaleString("en-IN")}</span><ChevronRight size={14} /></Link>)}</div> : <div className="copilot-empty-related"><Users size={17} /><div><strong>Ask a case-specific question to see related records.</strong><span>Copilot will link directly to the supporting cases and decision evidence.</span></div></div>}</section></div><div className="copilot-footer"><span><Clock3 size={13} /> Answers are generated from the current recovery context.</span><span>Never exposes provider credentials in the browser.</span></div></div></main>
  </div>;
}
