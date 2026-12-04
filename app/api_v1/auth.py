from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from ..auth_store import AuthError, auth_store
from ..security import ensure_csrf, login_limiter, verify_credentials, verify_csrf
from ..store import store
from .deps import api_actor, api_csrf, run_io, session_info

router = APIRouter(prefix="/auth", tags=["auth"])


class SetupPayload(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    password: str = Field(..., min_length=10, max_length=72)
    confirm_password: str = Field(..., min_length=10, max_length=72)


class LoginPayload(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class ChangePasswordPayload(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=10, max_length=72)
    confirm_password: str = Field(..., min_length=10, max_length=72)
    new_username: str | None = Field(default=None, max_length=64)


@router.get("/me")
async def get_me(request: Request) -> dict:
    return {"ok": True, **session_info(request)}


@router.post("/setup")
async def setup_admin(payload: SetupPayload, request: Request) -> dict:
    verify_csrf(request, request.headers.get("x-csrf-token", ""))
    if auth_store.is_configured():
        raise HTTPException(status_code=409, detail="管理员账号已经创建，请直接登录。")
    if payload.password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="两次输入的密码不一致。")
    try:
        username = await run_io(auth_store.create_initial_account, payload.username, payload.password)
    except AuthError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    request.session.clear()
    request.session["authenticated"] = True
    request.session["username"] = username
    request.session["session_version"] = auth_store.session_version()
    ensure_csrf(request)
    await run_io(store.audit, username, "setup admin account", "auth.json")
    return {"ok": True, **session_info(request)}


@router.post("/login")
async def login(payload: LoginPayload, request: Request) -> dict:
    verify_csrf(request, request.headers.get("x-csrf-token", ""))
    if not auth_store.is_configured():
        raise HTTPException(status_code=403, detail="请先创建管理员账号。")
    ip = request.client.host if request.client else "unknown"
    if not login_limiter.allowed(ip):
        raise HTTPException(status_code=429, detail="登录尝试次数过多，请稍后再试。")
    valid = await run_io(verify_credentials, payload.username.strip(), payload.password)
    if not valid:
        login_limiter.record_failure(ip)
        raise HTTPException(status_code=401, detail="用户名或密码错误。")
    login_limiter.clear(ip)
    request.session.clear()
    request.session["authenticated"] = True
    request.session["username"] = auth_store.username()
    request.session["session_version"] = auth_store.session_version()
    ensure_csrf(request)
    return {"ok": True, **session_info(request)}


@router.post("/logout")
async def logout(request: Request, _: None = Depends(api_csrf)) -> dict:
    request.session.clear()
    ensure_csrf(request)
    return {"ok": True, **session_info(request)}


@router.post("/password")
async def change_password(payload: ChangePasswordPayload, request: Request, _: None = Depends(api_csrf)) -> dict:
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="两次输入的新密码不一致。")
    try:
        username, next_ver = await run_io(
            auth_store.change_credentials,
            payload.current_password,
            payload.new_password,
            payload.new_username,
        )
    except AuthError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    request.session["authenticated"] = True
    request.session["username"] = username
    request.session["session_version"] = next_ver
    ensure_csrf(request)
    await run_io(store.audit, username, "change credentials", "auth.json")
    return {"ok": True, "message": "账号与密码已更新，其他设备会话已自动失效。", **session_info(request)}


@router.post("/revoke-sessions")
async def revoke_sessions(request: Request, _: None = Depends(api_csrf)) -> dict:
    next_ver = await run_io(auth_store.revoke_sessions)
    request.session["session_version"] = next_ver
    user = api_actor(request)
    await run_io(store.audit, user, "revoke other sessions", "auth.json")
    return {"ok": True, "message": "已吊销其他设备上的所有登录会话。", **session_info(request)}
