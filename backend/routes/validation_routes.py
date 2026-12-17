import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from auth import get_current_user
from database import db_session

router = APIRouter(prefix="/api", tags=["Validation & Settings"])


# ---------- Expert Annotations (RQ1: Precision, Recall, F1, Cohen's Kappa) ----------

class ExpertAnnotationRequest(BaseModel):
    evaluation_id: int
    expert_name: str = Field(..., min_length=2, max_length=80)
    tp_count: int = Field(..., ge=0)
    fp_count: int = Field(..., ge=0)
    fn_count: int = Field(..., ge=0)
    tn_count: int = Field(default=10, ge=0)
    notes: str = ""


def _compute_metrics(tp: int, fp: int, fn: int, tn: int):
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

    total = tp + fp + fn + tn
    if total > 0:
        po = (tp + tn) / total
        p_sys_pos = (tp + fp) / total
        p_exp_pos = (tp + fn) / total
        p_sys_neg = (fn + tn) / total
        p_exp_neg = (fp + tn) / total
        pe = (p_sys_pos * p_exp_pos) + (p_sys_neg * p_exp_neg)
        kappa = (po - pe) / (1 - pe) if (1 - pe) > 1e-9 else 1.0
    else:
        kappa = 0.0

    return round(precision, 3), round(recall, 3), round(f1, 3), round(kappa, 3)


@router.get("/validation/expert")
def list_expert_annotations(user: dict = Depends(get_current_user)):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT ea.*, e.title AS evaluation_title
            FROM expert_annotations ea
            JOIN evaluations e ON e.id = ea.evaluation_id
            WHERE ea.user_id = ?
            ORDER BY ea.created_at DESC
            """,
            (user["id"],),
        ).fetchall()
    items = [dict(r) for r in rows]
    avg = {
        "precision": round(sum(x["precision_val"] for x in items) / len(items), 3) if items else 0.0,
        "recall": round(sum(x["recall_val"] for x in items) / len(items), 3) if items else 0.0,
        "f1": round(sum(x["f1_val"] for x in items) / len(items), 3) if items else 0.0,
        "kappa": round(sum(x["kappa_val"] for x in items) / len(items), 3) if items else 0.0,
    }
    return {"annotations": items, "averages": avg}


@router.post("/validation/expert")
def create_expert_annotation(body: ExpertAnnotationRequest, user: dict = Depends(get_current_user)):
    with db_session() as conn:
        ev = conn.execute(
            "SELECT id FROM evaluations WHERE id = ? AND user_id = ?",
            (body.evaluation_id, user["id"]),
        ).fetchone()
        if not ev:
            raise HTTPException(status_code=404, detail="Evaluation not found.")

        p, r, f1, kappa = _compute_metrics(body.tp_count, body.fp_count, body.fn_count, body.tn_count)
        cur = conn.execute(
            """
            INSERT INTO expert_annotations (
                evaluation_id, user_id, expert_name, tp_count, fp_count, fn_count, tn_count,
                notes, precision_val, recall_val, f1_val, kappa_val
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                body.evaluation_id,
                user["id"],
                body.expert_name.strip(),
                body.tp_count,
                body.fp_count,
                body.fn_count,
                body.tn_count,
                body.notes.strip(),
                p,
                r,
                f1,
                kappa,
            ),
        )
        row = conn.execute("SELECT * FROM expert_annotations WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


# ---------- SUS User Study (RQ3: System Usability Scale, Task Success, Time on Task) ----------

class SusSubmitRequest(BaseModel):
    evaluation_id: Optional[int] = None
    participant_label: str = Field(..., min_length=1, max_length=60)
    condition: str = Field(..., pattern="^(before|after)$")
    answers: List[int] = Field(..., min_length=10, max_length=10)
    task_success: bool = True
    time_on_task_sec: float = Field(default=45.0, ge=0.0)


def _calculate_sus(answers: List[int]) -> float:
    """
    Standard Brooke (1996) System Usability Scale formula:
      Odd items (1,3,5,7,9 -> index 0,2,4,6,8): score - 1
      Even items (2,4,6,8,10 -> index 1,3,5,7,9): 5 - score
      Total * 2.5 => 0..100
    """
    total = 0
    for idx, val in enumerate(answers):
        clamped = max(1, min(5, int(val)))
        if idx % 2 == 0:
            total += clamped - 1
        else:
            total += 5 - clamped
    return round(total * 2.5, 1)


@router.get("/validation/sus")
def list_sus_responses(user: dict = Depends(get_current_user)):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM sus_responses WHERE user_id = ? ORDER BY created_at DESC",
            (user["id"],),
        ).fetchall()
    items = [dict(r) for r in rows]
    before = [x for x in items if x["condition"] == "before"]
    after = [x for x in items if x["condition"] == "after"]

    def _stats(group):
        if not group:
            return {"count": 0, "avg_sus": 0.0, "success_rate": 0.0, "avg_time_sec": 0.0}
        return {
            "count": len(group),
            "avg_sus": round(sum(x["sus_score"] for x in group) / len(group), 1),
            "success_rate": round(100.0 * sum(x["task_success"] for x in group) / len(group), 1),
            "avg_time_sec": round(sum(x["time_on_task_sec"] for x in group) / len(group), 1),
        }

    return {
        "responses": items,
        "summary": {"before": _stats(before), "after": _stats(after)},
    }


@router.post("/validation/sus")
def submit_sus(body: SusSubmitRequest, user: dict = Depends(get_current_user)):
    sus_score = _calculate_sus(body.answers)
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO sus_responses (
                user_id, evaluation_id, participant_label, condition,
                answers_json, sus_score, task_success, time_on_task_sec
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user["id"],
                body.evaluation_id,
                body.participant_label.strip(),
                body.condition,
                json.dumps(body.answers),
                sus_score,
                1 if body.task_success else 0,
                body.time_on_task_sec,
            ),
        )
        row = conn.execute("SELECT * FROM sus_responses WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


# ---------- User Settings (Configurable Weights & External VLM API) ----------

class SettingsUpdateRequest(BaseModel):
    weight_accessibility: float = Field(..., ge=0.0, le=1.0)
    weight_readability: float = Field(..., ge=0.0, le=1.0)
    weight_layout: float = Field(..., ge=0.0, le=1.0)
    weight_consistency: float = Field(..., ge=0.0, le=1.0)
    weight_heuristics: float = Field(..., ge=0.0, le=1.0)
    vlm_provider: str = Field(default="builtin")
    vlm_api_key: str = Field(default="")
    privacy_auto_delete_days: int = Field(default=30, ge=1, le=365)


@router.get("/settings")
def get_settings(user: dict = Depends(get_current_user)):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM user_settings WHERE user_id = ?", (user["id"],)).fetchone()
        if not row:
            conn.execute("INSERT INTO user_settings (user_id) VALUES (?)", (user["id"],))
            row = conn.execute("SELECT * FROM user_settings WHERE user_id = ?", (user["id"],)).fetchone()
    d = dict(row)
    # Mask API key when returning to UI
    if d.get("vlm_api_key"):
        k = d["vlm_api_key"]
        d["vlm_api_key_masked"] = (k[:4] + "••••" + k[-4:]) if len(k) > 8 else "••••"
    else:
        d["vlm_api_key_masked"] = ""
    return d


@router.put("/settings")
def update_settings(body: SettingsUpdateRequest, user: dict = Depends(get_current_user)):
    with db_session() as conn:
        existing = conn.execute("SELECT vlm_api_key FROM user_settings WHERE user_id = ?", (user["id"],)).fetchone()
        new_key = body.vlm_api_key.strip()
        if new_key == "__KEEP__" and existing:
            new_key = existing["vlm_api_key"]

        conn.execute(
            """
            UPDATE user_settings
            SET weight_accessibility = ?, weight_readability = ?, weight_layout = ?,
                weight_consistency = ?, weight_heuristics = ?,
                vlm_provider = ?, vlm_api_key = ?, privacy_auto_delete_days = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = ?
            """,
            (
                body.weight_accessibility,
                body.weight_readability,
                body.weight_layout,
                body.weight_consistency,
                body.weight_heuristics,
                body.vlm_provider,
                new_key,
                body.privacy_auto_delete_days,
                user["id"],
            ),
        )
    return {"saved": True}
