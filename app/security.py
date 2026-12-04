from __future__ import annotations

import hmac
import secrets
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Deque

import bcrypt
from fastapi import HTTPException, Request, status

from .auth_store import auth_store

# Dummy bcrypt hash used to equalize login latency when username does not match.
_DUMMY_BCRYPT_HASH = bcrypt.hashpw(b"homepage-admin-dummy-password", bcrypt.gensalt(rounds=12))


class LoginLimiter:
    def __init__(self, max_attempts: int = 8, window_minutes: int = 10, max_tracked_keys: int = 4096) -> None:
        self.max_attempts = max_attempts
        self.window = timedelta(minutes=window_minutes)
        self.max_tracked_keys = max_tracked_keys
        self.attempts: dict[str, Deque[datetime]] = {}

    def _prune(self, key: str, now: datetime | None = None) -> None:
        now = now or datetime.now(timezone.utc)
        q = self.attempts.get(key)
        if not q:
            return
        while q and now - q[0] > self.window:
            q.popleft()
        if not q:
            self.attempts.pop(key, None)

    def _evict_if_needed(self, now: datetime) -> None:
        if len(self.attempts) < self.max_tracked_keys:
            return
        for existing_key in list(self.attempts.keys()):
            self._prune(existing_key, now)
        while len(self.attempts) >= self.max_tracked_keys:
            oldest_key = next(iter(self.attempts))
            self.attempts.pop(oldest_key, None)

    def allowed(self, key: str) -> bool:
        self._prune(key)
        q = self.attempts.get(key)
        return len(q) < self.max_attempts if q else True

    def record_failure(self, key: str) -> None:
        now = datetime.now(timezone.utc)
        self._prune(key, now)
        if key not in self.attempts:
            self._evict_if_needed(now)
            self.attempts[key] = deque()
        self.attempts[key].append(now)

    def clear(self, key: str) -> None:
        self.attempts.pop(key, None)


login_limiter = LoginLimiter()


def verify_password(candidate: str) -> bool:
    return auth_store.verify_password(candidate)


def verify_credentials(username: str, password: str) -> bool:
    """Constant-time credential verification that resists username timing enumeration."""
    expected_user = auth_store.username()
    user_ok = hmac.compare_digest(username.encode("utf-8"), expected_user.encode("utf-8"))
    if user_ok:
        return auth_store.verify_password(password)
    # Run dummy bcrypt verification so invalid usernames take equivalent time.
    try:
        bcrypt.checkpw(password.encode("utf-8")[:72], _DUMMY_BCRYPT_HASH)
    except ValueError:
        pass
    return False


def _session_valid(request: Request) -> bool:
    if not request.session.get("authenticated"):
        return False
    session_ver = request.session.get("session_version")
    current_ver = auth_store.session_version()
    if session_ver is None:
        # Backward compatibility for sessions issued before session_version existed (only valid while current_ver == 1).
        return current_ver == 1
    try:
        return int(session_ver) == current_ver
    except (TypeError, ValueError):
        return False


def require_auth(request: Request) -> None:
    if request.url.path.startswith("/api/"):
        require_api_auth(request)
        return
    if not auth_store.is_configured():
        raise HTTPException(status_code=status.HTTP_303_SEE_OTHER, headers={"Location": "/setup"})
    if not _session_valid(request):
        request.session.clear()
        raise HTTPException(status_code=status.HTTP_303_SEE_OTHER, headers={"Location": "/login"})


def require_api_auth(request: Request) -> None:
    if not auth_store.is_configured():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="请先完成管理员初始化设置。")
    if not _session_valid(request):
        request.session.clear()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="未登录或会话已过期，请重新登录。")


def ensure_csrf(request: Request) -> str:
    token = request.session.get("csrf")
    if not token:
        token = secrets.token_urlsafe(32)
        request.session["csrf"] = token
    return token


def verify_csrf(request: Request, token: str | None) -> None:
    expected = request.session.get("csrf")
    if not expected or not token or not hmac.compare_digest(expected, token):
        raise HTTPException(status_code=403, detail="CSRF 校验失败，请刷新页面后重试。")
