import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import type { AuthState } from '@/types';
import { BrandMark } from '@/shell/AppShell';
import { Button, Callout, cn, Field, IconButton, Input } from '@/ui';

function strengthOf(pw: string) {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 10) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^a-zA-Z0-9]/.test(pw) || pw.length >= 16) s++;
  return s;
}

const STRENGTH_LABEL = ['', '弱', '一般', '良好', '强'];

export function AuthPage({ mode }: { mode: 'login' | 'setup' }) {
  const { auth, setAuth } = useAuth();
  const [username, setUsername] = useState(mode === 'setup' ? 'admin' : '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const strength = strengthOf(password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'setup') {
      if (password.length < 10) return setError('密码至少需要 10 个字符。');
      if (password !== confirm) return setError('两次输入的密码不一致。');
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

  const capsHandler = (e: React.KeyboardEvent) => setCapsLock(e.getModifierState('CapsLock'));

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-5 sm:p-8">
      <div className="w-full max-w-[420px] animate-rise">
        {/* Brand mark */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="flex items-center gap-2.5 mb-4">
            <BrandMark size={38} />
            <div className="text-left">
              <div className="text-[19px] font-bold tracking-tight text-fg leading-none">
                homepage<span className="text-accent">.</span>
              </div>
              <div className="text-[11px] text-faint mt-1">Admin Workspace · v{auth?.version || '0.6.0'}</div>
            </div>
          </div>
          <h1 className="text-[24px] font-bold tracking-tight text-fg">
            {mode === 'setup' ? '初始化管理员账号' : '欢迎回到工作空间'}
          </h1>
          <p className="mt-1.5 text-[13.5px] text-dim max-w-sm leading-relaxed">
            {mode === 'setup'
              ? '设置管理员凭据以保护你的 Homepage 配置文件，凭据会加密保存在本地数据目录。'
              : '登录以编排导航标签、应用分组、组件与备份。'}
          </p>
        </div>

        {/* Soft White Card */}
        <form
          onSubmit={submit}
          className="bg-raised border border-line rounded-[20px] shadow-card p-6 sm:p-7 space-y-4"
        >
          <Field label="用户名" htmlFor="auth-user">
            <Input
              id="auth-user"
              icon={User}
              autoComplete="username"
              autoFocus={mode === 'login'}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              required
            />
          </Field>

          <Field
            label="密码"
            htmlFor="auth-pass"
            aside={capsLock ? <span className="text-warn">大写锁定已开启</span> : undefined}
          >
            <Input
              id="auth-pass"
              icon={Lock}
              type={showPwd ? 'text' : 'password'}
              autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
              autoFocus={mode === 'setup'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyUp={capsHandler}
              onKeyDown={capsHandler}
              placeholder={mode === 'setup' ? '至少 10 位字符' : '输入密码'}
              required
              suffix={
                <IconButton
                  icon={showPwd ? EyeOff : Eye}
                  label={showPwd ? '隐藏密码' : '显示密码'}
                  size="xs"
                  onClick={() => setShowPwd((v) => !v)}
                />
              }
            />
          </Field>

          {mode === 'setup' && (
            <>
              <div className="flex items-center gap-2.5 -mt-1">
                <div className="flex-1 grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((lvl) => (
                    <span
                      key={lvl}
                      className={cn(
                        'h-1.5 rounded-full transition-colors',
                        strength >= lvl ? (strength >= 3 ? 'bg-ok' : strength === 2 ? 'bg-warn' : 'bg-bad') : 'bg-sunken'
                      )}
                    />
                  ))}
                </div>
                <span className="w-16 text-right text-[11.5px] text-faint">
                  {password ? `强度 ${STRENGTH_LABEL[strength] || '弱'}` : '至少 10 位'}
                </span>
              </div>

              <Field label="确认密码" htmlFor="auth-confirm">
                <Input
                  id="auth-confirm"
                  icon={Lock}
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="再次输入密码"
                  invalid={!!confirm && confirm !== password}
                  required
                />
              </Field>
            </>
          )}

          {error && <Callout tone="bad">{error}</Callout>}

          <Button type="submit" variant="primary" size="lg" block loading={submitting} iconRight={ArrowRight} className="mt-2">
            {mode === 'setup' ? '创建并进入工作空间' : '登录控制台'}
          </Button>

          {auth?.legacy_env_auth && mode === 'login' && (
            <p className="text-[12px] text-faint text-center leading-relaxed pt-1">
              当前使用环境变量凭据登录，建议登录后在「系统设置」中迁移。
            </p>
          )}
        </form>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[12px] text-faint">
          <ShieldCheck className="size-3.5 text-ok" />
          <span>每次配置写入自动备份 · 可随时在备份中心恢复</span>
        </div>
      </div>
    </div>
  );
}
