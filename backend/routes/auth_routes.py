import hashlib
import hmac
import secrets
import time
from typing import Optional
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from database import db_session
from auth import hash_password, verify_password, create_access_token, get_current_user

router = APIRouter(prefix="/api/auth", tags=["Authentication & Security"])


def _hash_otp(code: str) -> str:
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


def _log_audit(conn, user_id: Optional[int], event_type: str, request: Request, details: str = ""):
    ip = request.client.host if request.client else "127.0.0.1"
    ua = (request.headers.get("user-agent") or "")[:180]
    conn.execute(
        "INSERT INTO audit_logs (user_id, event_type, ip_address, user_agent, details) VALUES (?, ?, ?, ?, ?)",
        (user_id, event_type, ip, ua, details),
    )


def _create_otp_challenge(conn, user_id: int) -> tuple[str, str]:
    code = f"{secrets.randbelow(900000) + 100000}"
    challenge_token = secrets.token_urlsafe(24)
    expires_at = int(time.time()) + 300  # 5 minutes
    conn.execute(
        """
        INSERT INTO otp_challenges (user_id, challenge_token, code_hash, purpose, expires_at)
        VALUES (?, ?, ?, 'login_2fa', ?)
        """,
        (user_id, challenge_token, _hash_otp(code), expires_at),
    )
    return challenge_token, code


def _public_user(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "auth_provider": row["auth_provider"] if "auth_provider" in row.keys() else "local",
        "two_factor_enabled": bool(row["two_factor_enabled"]) if "two_factor_enabled" in row.keys() else True,
        "created_at": row["created_at"],
    }


class SignUpRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=4, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="Student / Researcher", max_length=60)
    enable_2fa: bool = True


class LoginRequest(BaseModel):
    email: str
    password: str


class Verify2FARequest(BaseModel):
    challenge_token: str
    code: str = Field(..., min_length=6, max_length=6)


class Resend2FARequest(BaseModel):
    challenge_token: str


class GoogleAuthRequest(BaseModel):
    id_token: Optional[str] = None
    email: Optional[str] = None
    name: Optional[str] = None
    google_sub: Optional[str] = None


class Toggle2FARequest(BaseModel):
    enabled: bool


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(body: SignUpRequest, request: Request):
    email = body.email.strip().lower()
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    with db_session() as conn:
        existing = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            if verify_password(body.password, existing["password_hash"]):
                _log_audit(conn, existing["id"], "signup_auto_login", request, "Existing account signed in")
                if existing["two_factor_enabled"]:
                    challenge_token, code = _create_otp_challenge(conn, existing["id"])
                    _log_audit(conn, existing["id"], "2fa_challenge_issued", request, "Auto-login 2FA")
                    return {
                        "requires_2fa": True,
                        "challenge_token": challenge_token,
                        "email": email,
                        "dev_otp_preview": code,
                        "message": "Welcome back! Enter the 6-digit 2FA verification code to sign in.",
                    }
                token = create_access_token(existing["id"], email)
                return {"requires_2fa": False, "token": token, "user": _public_user(existing)}
            raise HTTPException(
                status_code=409,
                detail="This email is already registered with a different password. Switch to Sign In or check your password.",
            )

        pw_hash = hash_password(body.password)
        cur = conn.execute(
            """
            INSERT INTO users (name, email, role, password_hash, auth_provider, two_factor_enabled)
            VALUES (?, ?, ?, ?, 'local', ?)
            """,
            (body.name.strip(), email, body.role.strip(), pw_hash, 1 if body.enable_2fa else 0),
        )
        user_id = cur.lastrowid
        conn.execute("INSERT INTO user_settings (user_id) VALUES (?)", (user_id,))
        _log_audit(conn, user_id, "signup", request, f"2FA={'enabled' if body.enable_2fa else 'disabled'}")
        user = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()

        if body.enable_2fa:
            challenge_token, code = _create_otp_challenge(conn, user_id)
            _log_audit(conn, user_id, "2fa_challenge_issued", request, "Post-signup verification")
            return {
                "requires_2fa": True,
                "challenge_token": challenge_token,
                "email": email,
                "dev_otp_preview": code,
                "message": "Account created. Enter the 6-digit 2FA verification code to complete sign in.",
            }

    token = create_access_token(user_id, email)
    return {"requires_2fa": False, "token": token, "user": _public_user(user)}


@router.post("/login")
def login(body: LoginRequest, request: Request):
    email = body.email.strip().lower()
    now = int(time.time())

    with db_session() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not row:
            raise HTTPException(status_code=401, detail="Invalid email or password.")

        if (row["locked_until"] or 0) > now:
            wait_sec = row["locked_until"] - now
            raise HTTPException(
                status_code=429,
                detail=f"Too many failed attempts. Account temporarily locked for {wait_sec}s.",
            )

        if not verify_password(body.password, row["password_hash"]):
            attempts = (row["failed_login_attempts"] or 0) + 1
            locked_until = now + 120 if attempts >= 5 else 0
            conn.execute(
                "UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?",
                (attempts, locked_until, row["id"]),
            )
            _log_audit(conn, row["id"], "login_failed", request, f"Attempt {attempts}/5")
            raise HTTPException(status_code=401, detail="Invalid email or password.")

        # Password OK -> reset failed attempts
        conn.execute(
            "UPDATE users SET failed_login_attempts = 0, locked_until = 0 WHERE id = ?",
            (row["id"],),
        )
        _log_audit(conn, row["id"], "login_password_ok", request, "Password verified")

        if row["two_factor_enabled"]:
            challenge_token, code = _create_otp_challenge(conn, row["id"])
            _log_audit(conn, row["id"], "2fa_challenge_issued", request, "6-digit OTP generated")
            return {
                "requires_2fa": True,
                "challenge_token": challenge_token,
                "email": row["email"],
                "dev_otp_preview": code,
                "message": "Enter the 6-digit two-factor verification code.",
            }

        conn.execute("UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?", (row["id"],))
        _log_audit(conn, row["id"], "login_complete", request, "2FA bypassed (disabled by user)")

    token = create_access_token(row["id"], row["email"])
    return {"requires_2fa": False, "token": token, "user": _public_user(row)}


@router.post("/verify-2fa")
def verify_2fa(body: Verify2FARequest, request: Request):
    now = int(time.time())
    code_clean = body.code.strip()

    with db_session() as conn:
        ch = conn.execute(
            "SELECT * FROM otp_challenges WHERE challenge_token = ?",
            (body.challenge_token,),
        ).fetchone()
        if not ch:
            raise HTTPException(status_code=400, detail="Invalid 2FA challenge. Please sign in again.")
        if ch["used"]:
            raise HTTPException(status_code=400, detail="This verification code has already been used.")
        if ch["expires_at"] < now:
            raise HTTPException(status_code=400, detail="Verification code expired. Request a new code.")
        if ch["attempts"] >= 5:
            raise HTTPException(status_code=429, detail="Too many incorrect 2FA attempts. Please sign in again.")

        expected_hash = ch["code_hash"]
        if not hmac.compare_digest(_hash_otp(code_clean), expected_hash):
            conn.execute(
                "UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?",
                (ch["id"],),
            )
            _log_audit(conn, ch["user_id"], "2fa_failed", request, "Incorrect 6-digit code")
            raise HTTPException(status_code=401, detail="Incorrect 6-digit verification code.")

        conn.execute("UPDATE otp_challenges SET used = 1 WHERE id = ?", (ch["id"],))
        conn.execute("UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?", (ch["user_id"],))
        _log_audit(conn, ch["user_id"], "2fa_verified", request, "Two-factor authentication succeeded")
        user = conn.execute("SELECT * FROM users WHERE id = ?", (ch["user_id"],)).fetchone()

    token = create_access_token(user["id"], user["email"])
    return {"token": token, "user": _public_user(user)}


@router.post("/resend-2fa")
def resend_2fa(body: Resend2FARequest, request: Request):
    with db_session() as conn:
        ch = conn.execute(
            "SELECT user_id FROM otp_challenges WHERE challenge_token = ?",
            (body.challenge_token,),
        ).fetchone()
        if not ch:
            raise HTTPException(status_code=400, detail="Invalid 2FA session.")
        new_token, code = _create_otp_challenge(conn, ch["user_id"])
        _log_audit(conn, ch["user_id"], "2fa_resent", request, "New 6-digit OTP generated")
    return {"challenge_token": new_token, "dev_otp_preview": code}


@router.post("/google")
async def google_signin(body: GoogleAuthRequest, request: Request):
    """
    Google Sign-In endpoint:
    - If a real Google OAuth id_token is provided, verifies it via Google tokeninfo.
    - Otherwise supports local Google Workspace account selection for demo/testing.
    """
    email = (body.email or "").strip().lower()
    name = (body.name or "").strip()
    google_sub = (body.google_sub or "").strip()

    if body.id_token:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(
                    "https://oauth2.googleapis.com/tokeninfo",
                    params={"id_token": body.id_token},
                )
                if resp.status_code != 200:
                    raise HTTPException(status_code=401, detail="Invalid Google ID token.")
                info = resp.json()
                email = (info.get("email") or "").lower()
                name = info.get("name") or email.split("@")[0]
                google_sub = info.get("sub") or ""
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Google verification error: {exc}")

    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Valid Google email is required.")
    if not name:
        name = email.split("@")[0].replace(".", " ").title()
    if not google_sub:
        google_sub = "g_" + hashlib.sha256(email.encode("utf-8")).hexdigest()[:16]

    with db_session() as conn:
        user = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not user:
            placeholder_pw = hash_password(secrets.token_urlsafe(24))
            cur = conn.execute(
                """
                INSERT INTO users (name, email, role, password_hash, auth_provider, google_sub, two_factor_enabled)
                VALUES (?, ?, 'Google Workspace User', ?, 'google', ?, 1)
                """,
                (name, email, placeholder_pw, google_sub),
            )
            uid = cur.lastrowid
            conn.execute("INSERT INTO user_settings (user_id) VALUES (?)", (uid,))
            user = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        else:
            conn.execute(
                "UPDATE users SET auth_provider = 'google', google_sub = ? WHERE id = ?",
                (google_sub, user["id"]),
            )
            user = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()

        _log_audit(conn, user["id"], "google_signin", request, f"sub={google_sub}")

        if user["two_factor_enabled"]:
            challenge_token, code = _create_otp_challenge(conn, user["id"])
            _log_audit(conn, user["id"], "2fa_challenge_issued", request, "Google Sign-In 2FA")
            return {
                "requires_2fa": True,
                "challenge_token": challenge_token,
                "email": user["email"],
                "dev_otp_preview": code,
                "message": "Google account verified. Complete 2FA verification to enter workspace.",
            }

        conn.execute("UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?", (user["id"],))

    token = create_access_token(user["id"], user["email"])
    return {"requires_2fa": False, "token": token, "user": _public_user(user)}


@router.post("/logout")
def logout(request: Request, user: dict = Depends(get_current_user)):
    with db_session() as conn:
        _log_audit(conn, user["id"], "logout", request, "User signed out")
    return {"message": "Signed out successfully. Your evaluations remain safely stored."}


@router.get("/me")
def me(user: dict = Depends(get_current_user)):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    return {"user": _public_user(row)}


@router.get("/security")
def get_security_overview(user: dict = Depends(get_current_user)):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
        logs = conn.execute(
            "SELECT id, event_type, ip_address, details, created_at FROM audit_logs WHERE user_id = ? ORDER BY id DESC LIMIT 15",
            (user["id"],),
        ).fetchall()
    return {
        "user": _public_user(row),
        "last_login_at": row["last_login_at"],
        "audit_logs": [dict(r) for r in logs],
    }


@router.post("/toggle-2fa")
def toggle_2fa(body: Toggle2FARequest, request: Request, user: dict = Depends(get_current_user)):
    with db_session() as conn:
        conn.execute(
            "UPDATE users SET two_factor_enabled = ? WHERE id = ?",
            (1 if body.enabled else 0, user["id"]),
        )
        _log_audit(
            conn,
            user["id"],
            "2fa_toggled",
            request,
            f"2FA {'enabled' if body.enabled else 'disabled'}",
        )
    return {"two_factor_enabled": body.enabled}
