import React, { useState } from 'react';
import { Eye, EyeOff, LayoutGrid, Lock, ShieldCheck, Sparkles } from 'lucide-react';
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
    <div className="min-h-screen relative flex items-center justify-center p-4 overflow-hidden">
      {/* Subtle decorative ambient glow */}
      <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[280px] rounded-full bg-indigo-500/15 blur-[110px]" />

      <div className="relative z-10 w-full max-w-[400px] card p-7 sm:p-8 space-y-6 anim-scale">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-violet-600 text-white grid place-items-center shadow-[0_6px_18px_-3px_rgba(99,102,241,0.6),inset_0_1px_0_rgba(255,255,255,0.3)]">
                <LayoutGrid className="w-5 h-5" />
              </span>
              <div>
                <div className="text-[15.5px] font-semibold tracking-tight text-ink">
                  Homepage <span className="text-muted font-normal">Admin</span>
                </div>
                <div className="text-[11px] text-subtle">Studio v{auth?.version || '0.6.0'}</div>
              </div>
            </div>
            <span className="badge badge-accent">
              <Sparkles className="w-3 h-3" />
              控制台
            </span>
          </div>

          <div className="pt-1">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              {mode === 'setup' ? '创建管理员账号' : '欢迎回来'}
            </h1>
            <p className="text-xs text-muted mt-1 leading-relaxed">
              {mode === 'setup'
                ? '首次运行请设置管理员凭据，账号与 Session 密钥将安全加密保存在 /data/auth.json。'
                : '登录以管理你的 Homepage 服务画布、Widget 与配置备份。'}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="text-xs px-3.5 py-2.5 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">管理员用户名</span>
            <input
              className="input h-10"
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
                className="input h-10 pr-10"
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
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-muted hover:text-ink"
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
                      className={`h-1 rounded-full transition-colors ${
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
                className="input h-10"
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

          <button type="submit" className="btn btn-primary w-full h-10 text-sm" disabled={submitting}>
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
                ? '创建管理员并进入'
                : '登录控制台'}
          </button>
        </form>
      </div>
    </div>
  );
}
