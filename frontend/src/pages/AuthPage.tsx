import React, { useState } from 'react';
import { Eye, EyeOff, LayoutGrid, Lock, ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import type { AuthState } from '@/types';

export function AuthPage({ mode }: { mode: 'login' | 'setup' }) {
  const { auth, setAuth } = useAuth();
  const [username, setUsername] = useState(mode === 'setup' ? 'admin' : '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pwdStrength = (() => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 10) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^a-zA-Z0-9]/.test(password) || password.length >= 16) score++;
    return score;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'setup') {
      if (password.length < 10) {
        setError('密码至少需要 10 个字符。');
        return;
      }
      if (password !== confirm) {
        setError('两次输入的密码不一致。');
        return;
      }
    }
    setSubmitting(true);
    try {
      const next = await apiFetch<AuthState>(mode === 'setup' ? '/auth/setup' : '/auth/login', {
        method: 'POST',
        body:
          mode === 'setup'
            ? { username: username.trim(), password, confirm_password: confirm }
            : { username: username.trim(), password },
      });
      setAuth(next);
    } catch (err: any) {
      setError(err?.message || (mode === 'setup' ? '初始化失败' : '登录失败'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-sm card p-6 sm:p-7 shadow-xl space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-accent text-white grid place-items-center shadow-sm">
              <LayoutGrid className="w-5 h-5" />
            </span>
            <div>
              <div className="text-base font-semibold tracking-tight text-ink">
                Homepage <span className="text-muted font-normal">Admin</span>
              </div>
              <div className="text-[11px] text-subtle">v{auth?.version || '0.6.0'}</div>
            </div>
          </div>
          <h1 className="text-xl font-semibold text-ink pt-2">
            {mode === 'setup' ? '创建管理员账号' : '登录控制台'}
          </h1>
          <p className="text-xs text-muted leading-relaxed">
            {mode === 'setup'
              ? '首次运行请设置管理员凭据，账号与 Session 密钥将加密持久化至 /data/auth.json。'
              : '使用管理员账号登录以可视化管理 Homepage 配置。'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="text-xs px-3 py-2.5 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">管理员用户名</span>
            <input
              className="input"
              required
              minLength={mode === 'setup' ? 3 : 1}
              maxLength={64}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">密码</span>
            <div className="relative">
              <input
                className="input pr-9"
                type={showPwd ? 'text' : 'password'}
                required
                minLength={mode === 'setup' ? 10 : 1}
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyUp={(e) => setCapsLock(e.getModifierState('CapsLock'))}
                autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                placeholder={mode === 'setup' ? '至少 10 位字符' : '请输入密码'}
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-ink"
                aria-label={showPwd ? '隐藏密码' : '显示密码'}
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {capsLock && (
              <span className="block text-[11px] text-amber-600 dark:text-amber-400">
                已开启大写锁定（Caps Lock）
              </span>
            )}
            {mode === 'setup' && password && (
              <div className="space-y-1 pt-0.5">
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((lvl) => (
                    <span
                      key={lvl}
                      className={`h-1 rounded-full ${
                        password.length < 10
                          ? lvl === 1
                            ? 'bg-danger'
                            : 'bg-surface-2'
                          : pwdStrength >= lvl
                            ? pwdStrength >= 3
                              ? 'bg-ok'
                              : 'bg-warn'
                            : 'bg-surface-2'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] text-muted">
                  {password.length < 10
                    ? `还差 ${10 - password.length} 个字符`
                    : pwdStrength >= 3
                      ? '密码强度良好'
                      : '建议混合大小写、数字与符号'}
                </span>
              </div>
            )}
          </label>

          {mode === 'setup' && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">确认密码</span>
              <input
                className="input"
                type={showPwd ? 'text' : 'password'}
                required
                minLength={10}
                maxLength={72}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                placeholder="再次输入密码"
              />
            </label>
          )}

          <button type="submit" className="btn btn-primary w-full h-9" disabled={submitting}>
            {mode === 'setup' ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
            {submitting
              ? mode === 'setup'
                ? '正在初始化…'
                : '登录中…'
              : mode === 'setup'
                ? '创建账号并进入'
                : '登录'}
          </button>
        </form>
      </div>
    </div>
  );
}
