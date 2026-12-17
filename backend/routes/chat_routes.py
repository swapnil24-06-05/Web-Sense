import os
from typing import Optional
import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from auth import get_current_user
from database import db_session

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))

router = APIRouter(prefix="/api/chat", tags=["Leo Assistant"])


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    active_tab: Optional[str] = "dashboard"
    evaluation_id: Optional[int] = None


@router.post("")
async def chat_with_leo(body: ChatRequest, user: dict = Depends(get_current_user)):
    msg = body.message.strip()
    q = msg.lower()

    with db_session() as conn:
        eval_count = conn.execute(
            "SELECT COUNT(*) AS c FROM evaluations WHERE user_id = ?", (user["id"],)
        ).fetchone()["c"]
        avg_row = conn.execute(
            "SELECT AVG(overall_score) AS a FROM evaluations WHERE user_id = ?", (user["id"],)
        ).fetchone()
        avg_score = round(avg_row["a"], 1) if avg_row and avg_row["a"] is not None else 0.0
        total_issues = conn.execute(
            "SELECT COUNT(*) AS c FROM issues i JOIN evaluations e ON e.id = i.evaluation_id WHERE e.user_id = ?",
            (user["id"],),
        ).fetchone()["c"]
        latest = conn.execute(
            """
            SELECT id, title, overall_score, input_type, viewport
            FROM evaluations WHERE user_id = ? ORDER BY id DESC LIMIT 1
            """,
            (user["id"],),
        ).fetchone()
        target_ev = None
        if body.evaluation_id:
            target_ev = conn.execute(
                "SELECT id, title, overall_score FROM evaluations WHERE id = ? AND user_id = ?",
                (body.evaluation_id, user["id"]),
            ).fetchone()
        ev_ref = target_ev or latest
        top_issue = None
        if ev_ref:
            top_issue = conn.execute(
                "SELECT title, suggested_fix, severity_label FROM issues WHERE evaluation_id = ? ORDER BY severity_level DESC, id ASC LIMIT 1",
                (ev_ref["id"],),
            ).fetchone()

    first_name = (user.get("name") or "there").split()[0]
    actions = []

    # Try live Gemini model if GEMINI_API_KEY is configured in backend/.env
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if gemini_key:
        context_note = (
            f"User: {first_name}. Total audits: {eval_count}, Avg UX score: {avg_score}/100, Total issues: {total_issues}. "
            + (f"Latest audit: '{ev_ref['title']}' ({ev_ref['overall_score']}/100). " if ev_ref else "No audits yet. ")
            + (f"Top priority issue: '{top_issue['title']}' - {top_issue['suggested_fix']}" if top_issue else "")
        )
        system_prompt = (
            "You are Leo, a concise, helpful UI/UX assistant inside the WebSense platform. "
            "Answer in 2-4 clear sentences using plain English. Ground your answer in this user's live workspace context:\n"
            + context_note
        )
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                r = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}",
                    json={
                        "contents": [{"parts": [{"text": f"{system_prompt}\n\nUser question: {msg}"}]}],
                        "generationConfig": {"maxOutputTokens": 220, "temperature": 0.4},
                    },
                )
                if r.status_code == 200:
                    data = r.json()
                    text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
                    if text:
                        if ev_ref:
                            actions = [{"label": "Open Full Report", "report_id": ev_ref["id"]}]
                        else:
                            actions = [{"label": "Start New Scan", "tab": "new"}]
                        return {"reply": text, "actions": actions, "model": "gemini-2.0-flash"}
        except Exception:
            pass

    if any(w in q for w in ("hello", "hi", "hey", "who are you", "good morning", "good afternoon", "good evening")):
        reply = (
            f"Hi {first_name}! I'm Leo, your WebSense UX assistant. "
            f"You currently have {eval_count} saved audit(s) with an average score of {avg_score}/100. "
            "Ask me anything about your audits, how WebSense works, WCAG contrast, button sizing, or PDF reports!"
        )
        actions = [{"label": "Start New Scan", "tab": "new"}, {"label": "Open UX Checklist", "tab": "checklist"}]

    elif any(w in q for w in ("how does", "pipeline", "work", "feature", "what can", "about websense")):
        reply = (
            "WebSense uses a 4-stage hybrid pipeline: (1) Input a screenshot, live URL, or HTML; "
            "(2) Visual & DOM analysis extracts UI elements, contrast, target sizes, and saliency heatmaps; "
            "(3) Rules (WCAG, Fitts's Law, Nielsen) + AI score the design; "
            "(4) Every issue is highlighted on your screen with plain-English fixes and a printable PDF report."
        )
        actions = [{"label": "View Methodology", "tab": "methodology"}, {"label": "Start New Scan", "tab": "new"}]

    elif any(w in q for w in ("average", "how many", "stats", "summary", "dashboard", "my audits")):
        reply = (
            f"Across your {eval_count} saved evaluation(s), your average UX score is {avg_score}/100 "
            f"with {total_issues} total issue(s) detected."
            + (f" Your latest audit is \"{latest['title']}\" ({latest['overall_score']}/100)." if latest else "")
        )
        if latest:
            actions = [{"label": "Open Latest Report", "report_id": latest["id"]}]

    elif any(w in q for w in ("attract", "improve", "better", "recommend", "suggestion", "grow")):
        reply = (
            "To attract and retain users: (1) Fix high-contrast & 44 px button issues first; (2) Show a clear headline + 1-click demo above the fold; "
            "(3) Add inline form error messages; and (4) Keep generous spacing and a consistent primary CTA colour."
        )
        if ev_ref:
            actions = [{"label": "View Strategic Roadmap", "report_id": ev_ref["id"]}]

    elif any(w in q for w in ("latest", "score", "audit", "report", "my site", "result", "problem", "issue")):
        if ev_ref:
            issue_txt = (
                f" Top priority fix: \"{top_issue['title']}\" — {top_issue['suggested_fix']}"
                if top_issue
                else ""
            )
            reply = (
                f"For \"{ev_ref['title']}\", the overall UX score is {ev_ref['overall_score']}/100.{issue_txt}"
            )
            actions = [{"label": "Open Full Report", "report_id": ev_ref["id"]}]
        else:
            reply = (
                "You haven't run an evaluation yet. Drop a screenshot or paste a link on the Dashboard, "
                "or click 'Login Audit' to test our Worked Example in seconds!"
            )
            actions = [{"label": "Go to New Scan", "tab": "new"}]

    elif any(w in q for w in ("contrast", "color", "colour", "faint", "wcag", "read", "font", "text")):
        reply = (
            "For clear readability, WCAG 2.1 AA asks for at least 4.5:1 contrast for normal text (3.0:1 for large headings) and >= 14 px body text. "
            "Replace faint grey text like #9AA5B1 with #475569 or #181D16 on light backgrounds. You can test colours live in the Fix Simulator!"
        )
        if ev_ref:
            actions = [{"label": "Open Fix Simulator", "report_id": ev_ref["id"]}]

    elif any(w in q for w in ("button", "tap", "fitts", "size", "mobile", "44", "touch")):
        reply = (
            "According to Fitts's Law & WCAG 2.5.5, buttons and inputs should be at least 44 × 44 px so users can tap accurately on phones. "
            "Set `min-height: 44px; padding: 10px 18px;` and ensure there is no horizontal scrolling at 390 px width."
        )
        actions = [{"label": "Open UX Checklist", "tab": "checklist"}]

    elif any(w in q for w in ("heatmap", "saliency", "attention", "look", "eye")):
        reply = (
            "The Saliency Heatmap predicts where users' eyes naturally look first based on edge density, colour pop, and center bias. "
            "Toggle 'Saliency Heatmap' inside any Evaluation Report and adjust the opacity slider to inspect visual focus."
        )
        if ev_ref:
            actions = [{"label": "Inspect Heatmap", "report_id": ev_ref["id"]}]

    elif any(w in q for w in ("upload", "screenshot", "url", "link", "scan", "how to", "test")):
        reply = (
            "To scan a design: drop a PNG/JPG screenshot or paste any live website link into the 'Instant Problem Finder' on the Dashboard "
            "(or open 'New Scan'). WebSense renders live links in Chromium, highlights every issue, and gives simple fixes below the image."
        )
        actions = [{"label": "Open New Scan", "tab": "new"}]

    elif any(w in q for w in ("pdf", "print", "export", "download", "markdown")):
        reply = (
            "Open any evaluation report and click 'Print / PDF' in the top bar. "
            "WebSense generates a formatted report with the WebSense logo, highlighted screenshot, simple fixes, and user-attraction recommendations."
        )
        if ev_ref:
            actions = [{"label": "Open Latest Report", "report_id": ev_ref["id"]}]

    elif any(w in q for w in ("sus", "kappa", "validation", "ablation", "research", "fyp", "nielsen", "precision", "recall")):
        reply = (
            "In the Validation Lab, you can: (1) Record UX expert annotations to compute Precision, Recall, F1 & Cohen's Kappa (RQ1); "
            "(2) Compare Rules-Only vs. AI-Only vs. Hybrid on every report (RQ2); and (3) Track Before/After SUS scores (RQ3)."
        )
        actions = [{"label": "Open Validation Lab", "tab": "validation"}]

    elif any(w in q for w in ("2fa", "google", "security", "password", "sign", "privacy", "delete", "safe")):
        reply = (
            "Your account is protected with PBKDF2 password hashing, 6-digit Two-Factor Authentication (2FA), Google Sign-In linking, "
            "and a SQLite Security Audit Log. You can also delete any evaluation and its uploaded screenshot anytime from the Dashboard or Report."
        )
        actions = [{"label": "Open Settings", "tab": "settings"}]

    else:
        reply = (
            f"Thanks for asking, {first_name}! Regarding \"{msg[:60]}\": "
            + (
                f"your latest audit (\"{ev_ref['title']}\") scored {ev_ref['overall_score']}/100. "
                if ev_ref
                else "you can start by scanning a screenshot or live URL. "
            )
            + "If you'd like specific help, ask me about contrast, mobile button sizes, heatmaps, PDF exports, or SUS/Kappa validation."
        )
        actions = [
            {"label": "Start New Scan", "tab": "new"},
            {"label": "Methodology & Glossary", "tab": "methodology"},
        ]

    return {"reply": reply, "actions": actions}
