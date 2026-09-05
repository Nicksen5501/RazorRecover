"""
RazorRecover AI Copilot — LLM engine with DB fallback.

Queries live PostgreSQL data via SQLAlchemy and passes it as context to Gemini.
Returns structured natural-language answers.
"""

import os
import json
import logging
from sqlalchemy.orm import Session
from app.models import RevenueCase, AuditLog
import google.generativeai as genai

logger = logging.getLogger(__name__)

def _rule_based_answer(cases: list, logs: list, message: str) -> dict:
    """Fallback generator when Gemini key is absent or API fails."""
    m = message.lower().strip()
    
    total = len(cases)
    recovered_cases = [c for c in cases if c.status == "RECOVERED"]
    recovered = sum(float(c.recovered_amount or 0) for c in cases)
    active_cases = [c for c in cases if c.status not in ["RECOVERED", "STOPPED", "EXPIRED"]]
    at_risk = sum(float(c.amount or 0) for c in active_cases)
    expected_recovery = sum(float(c.expected_recovery or 0) for c in active_cases)
    rate = round((len(recovered_cases) / total) * 100, 2) if total else 0

    related_cases = []
    related_analytics = [
        {"label": "Revenue at Risk", "value": f"₹{int(at_risk):,}", "detail": f"{len(active_cases)} active cases"},
        {"label": "Total Recovered", "value": f"₹{int(recovered):,}", "detail": f"{len(recovered_cases)} recovered"},
        {"label": "Recovery Rate", "value": f"{rate}%", "detail": f"{len(recovered_cases)}/{total} cases"},
    ]

    # Handle Case Detail
    import re
    case_match = re.search(r"\b(?:case\s*#?|rc-?)(\d+)\b", m)
    if case_match:
        cid = int(case_match.group(1))
        c = next((item for item in cases if item.id == cid), None)
        if c:
            prob_pct = int((c.recovery_probability or 0) * 100)
            answer = (
                f"**Case RC-{str(c.id).zfill(5)} Overview:**\n\n"
                f"• **Customer:** `{c.customer_id or 'Unknown'}`\n"
                f"• **Amount:** ₹{int(c.amount or 0):,}\n"
                f"• **Status:** {c.status}\n"
                f"• **Recovery Probability:** {prob_pct}%\n"
                f"• **Failure Reason:** {c.failure_reason or 'Not specified'}\n"
                f"• **Recommended Action:** {c.recommended_action or 'None'}"
            )
            related_cases = [{
                "id": c.id,
                "customerName": c.customer_id or "Unknown",
                "amount": int(c.amount or 0),
                "reason": (c.failure_reason or "unknown")[:60],
                "score": prob_pct
            }]
            return {"answer": answer, "relatedCases": related_cases, "relatedAnalytics": related_analytics}
        else:
            return {"answer": f"Case RC-{str(cid).zfill(5)} was not found in PostgreSQL database.", "relatedCases": [], "relatedAnalytics": related_analytics}

    if "hello" in m or "hi" in m or "what can you do" in m or "explain" in m or "how does" in m:
        answer = (
            "Hello! I am **RazorRecover AI Copilot**. I analyze real-time PostgreSQL payment failure signals, "
            "track recovery performance, and recommend optimal intervention strategies.\n\n"
            "You can ask me questions such as:\n"
            "• *How much revenue have we recovered?*\n"
            "• *Which cases should I prioritize?*\n"
            "• *Why is recovery rate dropping?*\n"
            "• *Show me high-value failed payments.*"
        )
        return {"answer": answer, "relatedCases": [], "relatedAnalytics": related_analytics}

    if "prioriti" in m or "next" in m or "focus" in m or "which case" in m:
        priority = sorted(active_cases, key=lambda c: (-(c.amount or 0), -(c.recovery_probability or 0)))[:5]
        answer = "Here are your **top high-priority cases** to focus on right now:\n\n"
        for i, c in enumerate(priority, 1):
            answer += f"{i}. **RC-{str(c.id).zfill(5)}** — ₹{int(c.amount or 0):,} ({c.customer_id or 'Unknown'}) · {int((c.recovery_probability or 0)*100)}% probability\n"
        
        related_cases = [{
            "id": c.id,
            "customerName": c.customer_id or "Unknown",
            "amount": int(c.amount or 0),
            "reason": (c.failure_reason or "unknown")[:60],
            "score": int((c.recovery_probability or 0) * 100)
        } for c in priority]
        return {"answer": answer, "relatedCases": related_cases, "relatedAnalytics": related_analytics}

    if "high-value" in m or "high value" in m or "largest" in m:
        top_cases = sorted(active_cases, key=lambda c: -(c.amount or 0))[:5]
        answer = "Here are the **highest-value failed payments** in your active recovery queue:\n\n"
        for i, c in enumerate(top_cases, 1):
            answer += f"{i}. **RC-{str(c.id).zfill(5)}** — ₹{int(c.amount or 0):,} · Customer: `{c.customer_id or 'Unknown'}`\n"
        related_cases = [{
            "id": c.id,
            "customerName": c.customer_id or "Unknown",
            "amount": int(c.amount or 0),
            "reason": (c.failure_reason or "unknown")[:60],
            "score": int((c.recovery_probability or 0) * 100)
        } for c in top_cases]
        return {"answer": answer, "relatedCases": related_cases, "relatedAnalytics": related_analytics}

    if "recover" in m:
        answer = (
            f"Based on PostgreSQL data, you have successfully recovered **₹{int(recovered):,}** so far across **{len(recovered_cases)}** cases.\n\n"
            f"• Current Recovery Rate: **{rate}%**\n"
            f"• Total Revenue at Risk: **₹{int(at_risk):,}** across {len(active_cases)} active cases."
        )
        related_cases = [{
            "id": c.id,
            "customerName": c.customer_id or "Unknown",
            "amount": int(c.amount or 0),
            "reason": (c.failure_reason or "unknown")[:60],
            "score": int((c.recovery_probability or 0) * 100)
        } for c in recovered_cases[:5]]
        return {"answer": answer, "relatedCases": related_cases, "relatedAnalytics": related_analytics}

    # Generic Summary
    answer = (
        f"**Workspace Summary:**\n\n"
        f"• **Total Revenue Recovered:** ₹{int(recovered):,}\n"
        f"• **Revenue at Risk:** ₹{int(at_risk):,}\n"
        f"• **Expected Recovery:** ₹{int(expected_recovery):,}\n"
        f"• **Recovery Rate:** {rate}%\n"
        f"• **Active Cases:** {len(active_cases)} of {total} total cases"
    )
    related_cases = [{
        "id": c.id,
        "customerName": c.customer_id or "Unknown",
        "amount": int(c.amount or 0),
        "reason": (c.failure_reason or "unknown")[:60],
        "score": int((c.recovery_probability or 0) * 100)
    } for c in active_cases[:4]]
    return {"answer": answer, "relatedCases": related_cases, "relatedAnalytics": related_analytics}


def ask_copilot(db: Session, message: str) -> dict:
    """
    Main entry point called by FastAPI.
    """
    cases = db.query(RevenueCase).all()
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(15).all()

    api_key = os.environ.get("GEMINI_API_KEY", "") or os.environ.get("GOOGLE_API_KEY", "")

    if not api_key:
        res = _rule_based_answer(cases, logs, message)
        return {
            "success": True,
            "answer": res["answer"],
            "relatedCases": res["relatedCases"],
            "relatedAnalytics": res["relatedAnalytics"]
        }

    try:
        genai.configure(api_key=api_key)
        cases_data = [{
            "id": c.id,
            "customer_id": c.customer_id,
            "amount": float(c.amount or 0),
            "status": c.status,
            "expected_recovery": float(c.expected_recovery or 0),
            "recovery_probability": float(c.recovery_probability or 0),
            "failure_reason": c.failure_reason,
            "recovered_amount": float(c.recovered_amount or 0),
            "attempt_count": c.attempt_count,
        } for c in cases]
        
        logs_data = [{
            "case_id": l.case_id,
            "action": l.action,
            "actor": l.actor,
            "reason": l.reason,
            "created_at": l.created_at.isoformat() if l.created_at else None
        } for l in logs]

        prompt = f"""You are RazorRecover AI Copilot, a revenue recovery assistant.
Use the following live PostgreSQL data context to answer the user's message.

RULES:
1. For general/normal questions (e.g. "Hello", "What can you do?"), answer naturally.
2. For business questions, answer ONLY using the data below. Never invent numbers.
3. Format money in INR using the symbol ₹ (e.g., ₹70,000). DO NOT divide by 100.
4. Respond in valid JSON format ONLY, with these exact keys:
   - "answer": Your natural language response in Markdown.
   - "related_case_ids": Array of integers (up to 6 case IDs relevant to the answer).
   - "related_analytics": Array of objects (up to 4), each with "label", "value", and "detail" (e.g. {{"label": "Revenue at Risk", "value": "₹50,000", "detail": "Active cases"}}).

DETAILED CASES DATA:
{json.dumps(cases_data[:25])}

RECENT AUDIT LOGS:
{json.dumps(logs_data)}

USER MESSAGE: {message}
"""
        model = genai.GenerativeModel('gemini-1.5-flash')
        response = model.generate_content(
            prompt,
            generation_config={"response_mime_type": "application/json"}
        )
        data = json.loads(response.text)

        related_cases = []
        if "related_case_ids" in data and isinstance(data["related_case_ids"], list):
            for cid in data["related_case_ids"]:
                case = db.query(RevenueCase).filter(RevenueCase.id == cid).first()
                if case:
                    related_cases.append({
                        "id": case.id,
                        "customerName": case.customer_id or "Unknown",
                        "amount": int(case.amount or 0),
                        "reason": (case.failure_reason or "unknown")[:60],
                        "score": int((case.recovery_probability or 0) * 100)
                    })

        return {
            "success": True,
            "answer": data.get("answer", "I could not generate an answer."),
            "relatedCases": related_cases,
            "relatedAnalytics": data.get("related_analytics", [])
        }
    except Exception as e:
        logger.error(f"Gemini LLM error, falling back: {e}")
        res = _rule_based_answer(cases, logs, message)
        return {
            "success": True,
            "answer": res["answer"],
            "relatedCases": res["relatedCases"],
            "relatedAnalytics": res["relatedAnalytics"]
        }