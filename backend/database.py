import sqlite3
import os
from contextlib import contextmanager

DB_PATH = os.path.join(os.path.dirname(__file__), "data", "uiux_eval.db")


def get_connection() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, definition: str):
    cols = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def init_db():
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                role TEXT DEFAULT 'Student / Researcher',
                password_hash TEXT NOT NULL,
                auth_provider TEXT DEFAULT 'local',
                google_sub TEXT DEFAULT '',
                two_factor_enabled INTEGER DEFAULT 1,
                failed_login_attempts INTEGER DEFAULT 0,
                locked_until INTEGER DEFAULT 0,
                last_login_at TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS otp_challenges (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                challenge_token TEXT UNIQUE NOT NULL,
                code_hash TEXT NOT NULL,
                purpose TEXT DEFAULT 'login_2fa',
                expires_at INTEGER NOT NULL,
                attempts INTEGER DEFAULT 0,
                used INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                event_type TEXT NOT NULL,
                ip_address TEXT DEFAULT '',
                user_agent TEXT DEFAULT '',
                details TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS user_settings (
                user_id INTEGER PRIMARY KEY,
                weight_accessibility REAL DEFAULT 0.25,
                weight_readability REAL DEFAULT 0.20,
                weight_layout REAL DEFAULT 0.20,
                weight_consistency REAL DEFAULT 0.15,
                weight_heuristics REAL DEFAULT 0.20,
                vlm_provider TEXT DEFAULT 'builtin',
                vlm_api_key TEXT DEFAULT '',
                privacy_auto_delete_days INTEGER DEFAULT 30,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS evaluations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                input_type TEXT NOT NULL,
                source_url TEXT,
                viewport TEXT DEFAULT 'desktop',
                mode TEXT DEFAULT 'hybrid',
                image_path TEXT,
                heatmap_path TEXT,
                overall_score REAL NOT NULL,
                score_accessibility REAL NOT NULL,
                score_readability REAL NOT NULL,
                score_layout REAL NOT NULL,
                score_consistency REAL NOT NULL,
                score_heuristics REAL NOT NULL,
                elements_detected_json TEXT DEFAULT '[]',
                dom_summary_json TEXT DEFAULT '{}',
                ablation_json TEXT DEFAULT '{}',
                ai_summary TEXT DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS issues (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evaluation_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                category TEXT NOT NULL,
                severity_level INTEGER NOT NULL,
                severity_label TEXT NOT NULL,
                source_engine TEXT NOT NULL,
                rule_reference TEXT NOT NULL,
                evidence TEXT NOT NULL,
                suggested_fix TEXT NOT NULL,
                code_snippet TEXT DEFAULT '',
                bbox_x INTEGER DEFAULT 0,
                bbox_y INTEGER DEFAULT 0,
                bbox_w INTEGER DEFAULT 0,
                bbox_h INTEGER DEFAULT 0,
                is_resolved INTEGER DEFAULT 0,
                FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS expert_annotations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evaluation_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                expert_name TEXT NOT NULL,
                tp_count INTEGER DEFAULT 0,
                fp_count INTEGER DEFAULT 0,
                fn_count INTEGER DEFAULT 0,
                tn_count INTEGER DEFAULT 0,
                notes TEXT DEFAULT '',
                precision_val REAL DEFAULT 0.0,
                recall_val REAL DEFAULT 0.0,
                f1_val REAL DEFAULT 0.0,
                kappa_val REAL DEFAULT 0.0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS sus_responses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                evaluation_id INTEGER,
                participant_label TEXT NOT NULL,
                condition TEXT NOT NULL,
                answers_json TEXT NOT NULL,
                sus_score REAL NOT NULL,
                task_success INTEGER DEFAULT 1,
                time_on_task_sec REAL DEFAULT 0.0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (evaluation_id) REFERENCES evaluations(id) ON DELETE SET NULL
            );
            """
        )

        # Safe column migrations for existing databases
        _ensure_column(conn, "users", "auth_provider", "TEXT DEFAULT 'local'")
        _ensure_column(conn, "users", "google_sub", "TEXT DEFAULT ''")
        _ensure_column(conn, "users", "two_factor_enabled", "INTEGER DEFAULT 1")
        _ensure_column(conn, "users", "failed_login_attempts", "INTEGER DEFAULT 0")
        _ensure_column(conn, "users", "locked_until", "INTEGER DEFAULT 0")
        _ensure_column(conn, "users", "last_login_at", "TIMESTAMP")
