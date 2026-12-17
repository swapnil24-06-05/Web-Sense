import json
import os
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from auth import get_current_user
from database import db_session
from services.visual_analyzer import analyze_screenshot, generate_demo_login_screenshot
from services.dom_analyzer import capture_live_url, fetch_url_html, analyze_html_dom, render_dom_wireframe
from services.evaluator import evaluate_ui

router = APIRouter(prefix="/api/evaluations", tags=["Evaluations"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "uploads")


def _get_user_weights_and_vlm(user_id: int):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM user_settings WHERE user_id = ?", (user_id,)).fetchone()
    if not row:
        return None, "builtin", ""
    weights = {
        "Accessibility": row["weight_accessibility"],
        "Readability": row["weight_readability"],
        "Layout & Hierarchy": row["weight_layout"],
        "Consistency": row["weight_consistency"],
        "Usability Heuristics": row["weight_heuristics"],
    }
    return weights, row["vlm_provider"], row["vlm_api_key"]


def _save_evaluation(
    user_id: int,
    title: str,
    input_type: str,
    source_url: Optional[str],
    viewport: str,
    mode: str,
    image_rel: Optional[str],
    heatmap_rel: Optional[str],
    visual_res: Optional[dict],
    dom_res: Optional[dict],
    eval_res: dict,
) -> int:
    scores = eval_res["scores"]
    elements_json = json.dumps(visual_res.get("elements", []) if visual_res else [])
    dom_json = json.dumps(dom_res or {})
    ablation_json = json.dumps(eval_res["ablation"])

    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO evaluations (
                user_id, title, input_type, source_url, viewport, mode,
                image_path, heatmap_path, overall_score,
                score_accessibility, score_readability, score_layout,
                score_consistency, score_heuristics,
                elements_detected_json, dom_summary_json, ablation_json, ai_summary
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                title,
                input_type,
                source_url,
                viewport,
                mode,
                image_rel,
                heatmap_rel,
                scores["overall"],
                scores["Accessibility"],
                scores["Readability"],
                scores["Layout & Hierarchy"],
                scores["Consistency"],
                scores["Usability Heuristics"],
                elements_json,
                dom_json,
                ablation_json,
                eval_res["ai_summary"],
            ),
        )
        eval_id = cur.lastrowid

        for iss in eval_res["issues"]:
            conn.execute(
                """
                INSERT INTO issues (
                    evaluation_id, title, description, category, severity_level,
                    severity_label, source_engine, rule_reference, evidence,
                    suggested_fix, code_snippet, bbox_x, bbox_y, bbox_w, bbox_h
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    eval_id,
                    iss["title"],
                    iss["description"],
                    iss["category"],
                    iss["severity_level"],
                    iss["severity_label"],
                    iss["source_engine"],
                    iss["rule_reference"],
                    iss["evidence"],
                    iss["suggested_fix"],
                    iss["code_snippet"],
                    iss["bbox_x"],
                    iss["bbox_y"],
                    iss["bbox_w"],
                    iss["bbox_h"],
                ),
            )
    return eval_id


def _load_evaluation_detail(eval_id: int, user_id: int) -> dict:
    with db_session() as conn:
        ev = conn.execute(
            "SELECT * FROM evaluations WHERE id = ? AND user_id = ?",
            (eval_id, user_id),
        ).fetchone()
        if not ev:
            raise HTTPException(status_code=404, detail="Evaluation not found.")
        issues = conn.execute(
            "SELECT * FROM issues WHERE evaluation_id = ? ORDER BY severity_level DESC, id ASC",
            (eval_id,),
        ).fetchall()

    d = dict(ev)
    d["elements_detected"] = json.loads(d.pop("elements_detected_json", "[]") or "[]")
    d["dom_summary"] = json.loads(d.pop("dom_summary_json", "{}") or "{}")
    d["ablation"] = json.loads(d.pop("ablation_json", "{}") or "{}")
    d["issues"] = [dict(r) for r in issues]
    return d


@router.get("")
def list_evaluations(user: dict = Depends(get_current_user)):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT e.*,
              (SELECT COUNT(*) FROM issues i WHERE i.evaluation_id = e.id) AS issue_count,
              (SELECT COUNT(*) FROM issues i WHERE i.evaluation_id = e.id AND i.severity_level >= 3) AS high_count,
              (SELECT COUNT(*) FROM issues i WHERE i.evaluation_id = e.id AND i.is_resolved = 1) AS resolved_count
            FROM evaluations e
            WHERE e.user_id = ?
            ORDER BY e.created_at DESC
            """,
            (user["id"],),
        ).fetchall()

    items = [dict(r) for r in rows]
    avg_score = round(sum(r["overall_score"] for r in items) / len(items), 1) if items else 0.0
    total_issues = sum(r["issue_count"] for r in items)
    total_resolved = sum(r["resolved_count"] for r in items)
    return {
        "evaluations": items,
        "stats": {
            "total_evaluations": len(items),
            "avg_score": avg_score,
            "total_issues": total_issues,
            "total_resolved": total_resolved,
        },
    }


@router.get("/{eval_id}")
def get_evaluation(eval_id: int, user: dict = Depends(get_current_user)):
    return _load_evaluation_detail(eval_id, user["id"])


@router.post("/screenshot")
async def evaluate_screenshot(
    file: UploadFile = File(...),
    title: str = Form("Uploaded UI Screenshot"),
    viewport: str = Form("desktop"),
    mode: str = Form("hybrid"),
    user: dict = Depends(get_current_user),
):
    ext = os.path.splitext(file.filename or "screen.png")[1].lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp"):
        raise HTTPException(status_code=400, detail="Please upload a PNG, JPG, or WebP screenshot.")

    uid = uuid.uuid4().hex[:12]
    img_name = f"{uid}{ext}"
    heat_name = f"{uid}_heatmap.png"
    img_abs = os.path.join(UPLOAD_DIR, img_name)
    heat_abs = os.path.join(UPLOAD_DIR, heat_name)
    os.makedirs(UPLOAD_DIR, exist_ok=True)

    content = await file.read()
    with open(img_abs, "wb") as f:
        f.write(content)

    visual_res = analyze_screenshot(img_abs, heat_abs)
    weights, vlm_provider, vlm_key = _get_user_weights_and_vlm(user["id"])
    eval_res = await evaluate_ui(
        visual=visual_res,
        dom=None,
        mode=mode,
        viewport=viewport,
        weights=weights,
        vlm_provider=vlm_provider,
        vlm_api_key=vlm_key,
    )

    eval_id = _save_evaluation(
        user_id=user["id"],
        title=title.strip() or "Uploaded UI Screenshot",
        input_type="screenshot",
        source_url=None,
        viewport=viewport,
        mode=mode,
        image_rel=f"/uploads/{img_name}",
        heatmap_rel=f"/uploads/{heat_name}",
        visual_res=visual_res,
        dom_res=None,
        eval_res=eval_res,
    )
    return _load_evaluation_detail(eval_id, user["id"])


class UrlOrHtmlRequest(BaseModel):
    title: str = "Web Page Evaluation"
    url: Optional[str] = None
    html: Optional[str] = None
    viewport: str = "desktop"
    mode: str = "hybrid"


@router.post("/url")
async def evaluate_url_or_html(body: UrlOrHtmlRequest, user: dict = Depends(get_current_user)):
    if not body.url and not body.html:
        raise HTTPException(status_code=400, detail="Provide either a website URL or raw HTML.")

    uid = uuid.uuid4().hex[:12]
    img_name = f"{uid}_live.png"
    heat_name = f"{uid}_heatmap.png"
    img_abs = os.path.join(UPLOAD_DIR, img_name)
    heat_abs = os.path.join(UPLOAD_DIR, heat_name)

    html_content = body.html or ""
    input_type = "html"
    live_capture = None
    final_source_url = body.url

    if body.url and body.url.strip():
        input_type = "url"
        try:
            live_capture = await capture_live_url(body.url.strip(), img_abs, viewport=body.viewport)
            html_content = live_capture["html"]
            final_source_url = live_capture.get("final_url") or body.url.strip()
        except Exception as pw_exc:
            # Graceful fallback to HTTP fetch + wireframe if target blocks headless browser
            try:
                html_content = await fetch_url_html(body.url.strip())
            except Exception as exc:
                raise HTTPException(
                    status_code=400,
                    detail=f"Could not access URL ({pw_exc} / {exc}). Verify the URL is reachable or paste the HTML directly.",
                )

    dom_res = analyze_html_dom(html_content, live_capture=live_capture)
    if not live_capture:
        render_dom_wireframe(dom_res, html_content, img_abs, viewport=body.viewport)

    visual_res = analyze_screenshot(img_abs, heat_abs)
    # Merge live rendered DOM elements into visual elements if available
    if live_capture and live_capture.get("rendered_elements"):
        visual_res["elements"] = live_capture["rendered_elements"][:35]

    weights, vlm_provider, vlm_key = _get_user_weights_and_vlm(user["id"])
    eval_res = await evaluate_ui(
        visual=visual_res,
        dom=dom_res,
        mode=body.mode,
        viewport=body.viewport,
        weights=weights,
        vlm_provider=vlm_provider,
        vlm_api_key=vlm_key,
    )

    eval_id = _save_evaluation(
        user_id=user["id"],
        title=body.title.strip() or dom_res.get("page_title") or final_source_url or "Web Page Evaluation",
        input_type=input_type,
        source_url=final_source_url,
        viewport=body.viewport,
        mode=body.mode,
        image_rel=f"/uploads/{img_name}",
        heatmap_rel=f"/uploads/{heat_name}",
        visual_res=visual_res,
        dom_res=dom_res,
        eval_res=eval_res,
    )
    return _load_evaluation_detail(eval_id, user["id"])


class DemoRequest(BaseModel):
    mode: str = "hybrid"
    viewport: str = "mobile"


@router.post("/demo")
async def run_worked_example(body: DemoRequest, user: dict = Depends(get_current_user)):
    """
    Runs the Section 6 Worked Example (Login Screen) from the FYP PDF.
    """
    uid = uuid.uuid4().hex[:12]
    img_name = f"{uid}_demo_login.png"
    heat_name = f"{uid}_demo_heatmap.png"
    img_abs = os.path.join(UPLOAD_DIR, img_name)
    heat_abs = os.path.join(UPLOAD_DIR, heat_name)

    generate_demo_login_screenshot(img_abs)
    visual_res = analyze_screenshot(img_abs, heat_abs)

    weights, vlm_provider, vlm_key = _get_user_weights_and_vlm(user["id"])
    eval_res = await evaluate_ui(
        visual=visual_res,
        dom=None,
        mode=body.mode,
        viewport=body.viewport,
        weights=weights,
        vlm_provider=vlm_provider,
        vlm_api_key=vlm_key,
        is_demo=True,
    )

    eval_id = _save_evaluation(
        user_id=user["id"],
        title="Worked Example: Login Page Audit",
        input_type="demo",
        source_url=None,
        viewport=body.viewport,
        mode=body.mode,
        image_rel=f"/uploads/{img_name}",
        heatmap_rel=f"/uploads/{heat_name}",
        visual_res=visual_res,
        dom_res=None,
        eval_res=eval_res,
    )
    return _load_evaluation_detail(eval_id, user["id"])


class IssuePatchRequest(BaseModel):
    is_resolved: bool


@router.patch("/{eval_id}/issues/{issue_id}")
def toggle_issue_resolved(
    eval_id: int,
    issue_id: int,
    body: IssuePatchRequest,
    user: dict = Depends(get_current_user),
):
    with db_session() as conn:
        ev = conn.execute(
            "SELECT id FROM evaluations WHERE id = ? AND user_id = ?",
            (eval_id, user["id"]),
        ).fetchone()
        if not ev:
            raise HTTPException(status_code=404, detail="Evaluation not found.")
        conn.execute(
            "UPDATE issues SET is_resolved = ? WHERE id = ? AND evaluation_id = ?",
            (1 if body.is_resolved else 0, issue_id, eval_id),
        )
    return {"ok": True, "is_resolved": body.is_resolved}


@router.delete("/{eval_id}")
def delete_evaluation(eval_id: int, user: dict = Depends(get_current_user)):
    with db_session() as conn:
        ev = conn.execute(
            "SELECT image_path, heatmap_path FROM evaluations WHERE id = ? AND user_id = ?",
            (eval_id, user["id"]),
        ).fetchone()
        if not ev:
            raise HTTPException(status_code=404, detail="Evaluation not found.")
        conn.execute("DELETE FROM evaluations WHERE id = ? AND user_id = ?", (eval_id, user["id"]))

    # Remove uploaded files for privacy (Panel Q11)
    for rel in (ev["image_path"], ev["heatmap_path"]):
        if rel:
            fname = os.path.basename(rel)
            fpath = os.path.join(UPLOAD_DIR, fname)
            if os.path.exists(fpath):
                try:
                    os.remove(fpath)
                except OSError:
                    pass
    return {"deleted": True}
