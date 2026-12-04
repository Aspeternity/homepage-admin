import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';

function escapeCompose(v: string): string {
  return v.replace(/\$/g, '$$');
}

function randomSecret(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function CompatibilityPage() {
  const { pushToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [tab, setTab] = useState<'overview' | 'assistant'>('overview');
  const [overrideVer, setOverrideVer] = useState('');

  // Compose assistant state
  const [mode, setMode] = useState<'password' | 'oidc' | 'mcp'>('password');
  const [extUrl, setExtUrl] = useState('https://homepage.example.com');
  const [secret, setSecret] = useState('');
  const [password, setPassword] = useState('');
  const [oidcIssuer, setOidcIssuer] = useState('');
  const [oidcClientId, setOidcClientId] = useState('');
  const [oidcClientSecret, setOidcClientSecret] = useState('');
  const [oidcAuto, setOidcAuto] = useState(false);
  const [mcpToken, setMcpToken] = useState('');
  const [mcpWrite, setMcpWrite] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<any>('/compatibility');
      setData(res);
      setOverrideVer(res.prefs?.version_override || '');
      if (res.homepage_url) setExtUrl(res.homepage_url);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '读取兼容性信息失败。' });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  const runCheck = async () => {
    setChecking(true);
    try {
      const res = await apiFetch<any>('/compatibility/check', { method: 'POST' });
      setData(res);
      pushToast({ kind: 'success', message: '已完成版本与配置兼容性检查。' });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '检查失败。' });
    } finally {
      setChecking(false);
    }
  };

  const saveVersionOverride = async (reset = false) => {
    try {
      const res = await apiFetch<any>('/compatibility/version', {
        method: 'POST',
        body: { version: reset ? '' : overrideVer.trim(), reset },
      });
      setData(res);
      setOverrideVer(res.prefs?.version_override || '');
      pushToast({ kind: 'success', message: reset ? '已恢复自动版本识别。' : '已保存手动版本设置。' });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存失败。' });
    }
  };

  const composeYaml = useMemo(() => {
    const lines = ['environment:'];
    const u = extUrl.trim() || 'https://homepage.example.com';
    lines.push(`  HOMEPAGE_EXTERNAL_URL: "${escapeCompose(u)}"`);
    if (mode === 'password') {
      lines.push('  HOMEPAGE_AUTH_TYPE: "password"');
      lines.push(`  HOMEPAGE_AUTH_SECRET: "${secret ? escapeCompose(secret) : '${HOMEPAGE_AUTH_SECRET}'}"`);
      lines.push(`  HOMEPAGE_AUTH_PASSWORD: "${password ? escapeCompose(password) : '${HOMEPAGE_AUTH_PASSWORD}'}"`);
    } else if (mode === 'oidc') {
      lines.push('  HOMEPAGE_AUTH_TYPE: "oidc"');
      lines.push(`  HOMEPAGE_AUTH_SECRET: "${secret ? escapeCompose(secret) : '${HOMEPAGE_AUTH_SECRET}'}"`);
      lines.push(`  HOMEPAGE_OIDC_ISSUER: "${escapeCompose(oidcIssuer.trim() || 'https://auth.example.com/realms/homepage')}"`);
      lines.push(`  HOMEPAGE_OIDC_CLIENT_ID: "${escapeCompose(oidcClientId.trim() || 'homepage')}"`);
      lines.push(`  HOMEPAGE_OIDC_CLIENT_SECRET: "${oidcClientSecret ? escapeCompose(oidcClientSecret) : '${HOMEPAGE_OIDC_CLIENT_SECRET}'}"`);
      if (oidcAuto) lines.push('  HOMEPAGE_OIDC_AUTO_LOGIN: "true"');
    } else {
      lines.push('  HOMEPAGE_MCP_ENABLED: "true"');
      lines.push(`  HOMEPAGE_MCP_TOKEN: "${mcpToken ? escapeCompose(mcpToken) : '${HOMEPAGE_MCP_TOKEN}'}"`);
      if (mcpWrite) lines.push('  HOMEPAGE_MCP_ALLOW_WRITE: "true"');
    }
    return lines.join('\n');
  }, [mode, extUrl, secret, password, oidcIssuer, oidcClientId, oidcClientSecret, oidcAuto, mcpToken, mcpWrite]);

  if (loading || !data) return <div className="h-56 card animate-pulse bg-surface-2" />;

  const compat = data.compatibility || {};
  const report = data.report || {};
  const findings: any[] = report.findings || [];
  const warnings: any[] = compat.warnings || [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Homepage 2.x 兼容性中心</h1>
          <p className="text-xs text-muted mt-0.5">
            检测 Homepage 运行版本、核对配置与 Widget Schema 兼容性，并生成 Auth / OIDC / MCP Compose 配置
          </p>
        </div>
        <button type="button" className="btn btn-primary" disabled={checking} onClick={runCheck}>
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? '检查中…' : '立即检查兼容性'}
        </button>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-4">
          <div className="text-xs text-muted">当前 Homepage</div>
          <div className="text-xl font-semibold text-ink mt-1">
            {compat.known ? `v${compat.version}` : '未识别'}
          </div>
          <div className="text-[11px] text-subtle mt-0.5">
            {data.prefs?.version_override ? '手动指定版本' : data.auto_detection?.version ? '来自 Docker 发现' : '运行检查或手动指定'}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-muted">官方稳定版</div>
          <div className="text-xl font-semibold text-ink mt-1">
            {data.latest?.ok ? `v${data.latest.version}` : '待检查'}
          </div>
          <div className="text-[11px] text-subtle mt-0.5">
            {data.latest?.ok ? '来自 GitHub Releases' : '点击右上角立即检查'}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-muted">Admin 验证基线</div>
          <div className="text-xl font-semibold text-ink mt-1">v{data.supported_through}</div>
          <div className="text-[11px] text-subtle mt-0.5">当前配置专项回归基线</div>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-line">
        {(
          [
            ['overview', '检查结果与版本设置'],
            ['assistant', 'Auth / OIDC / MCP 配置生成器'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3.5 py-2 text-xs font-medium rounded-t-lg border-b-2 transition-colors ${
              tab === k
                ? 'border-accent text-accent bg-accent-soft/40'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <section className="lg:col-span-2 card p-4 space-y-3">
            <h2 className="text-sm font-semibold text-ink flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-accent" />
              配置核对结果
            </h2>
            {findings.length === 0 && warnings.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted">
                {report.checked_at ? '未发现已收录的兼容性问题。' : '尚未执行检查，点击右上角「立即检查兼容性」开始核对。'}
              </div>
            ) : (
              <div className="space-y-2">
                {warnings.map((w, i) => (
                  <div key={`w-${i}`} className="p-3 rounded-lg border border-rose-500/25 bg-rose-500/10 flex items-start gap-2.5 text-xs">
                    <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-ink">{w.title}</strong>
                      <p className="text-muted mt-0.5">{w.message}</p>
                    </div>
                  </div>
                ))}
                {findings.map((f, i) => (
                  <div key={`f-${i}`} className="p-3 rounded-lg border border-line bg-surface-2/40 flex items-start gap-2.5 text-xs">
                    {f.level === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-ok shrink-0 mt-0.5" />
                    )}
                    <div>
                      <strong className="text-ink">{f.title}</strong>
                      <p className="text-muted mt-0.5">{f.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className="card p-4 space-y-3 h-fit">
            <h2 className="text-sm font-semibold text-ink">手动指定 Homepage 版本</h2>
            <p className="text-xs text-muted">未配置 Docker 发现时，可手动填写运行版本以启用针对性检查。</p>
            <input
              className="input"
              value={overrideVer}
              onChange={(e) => setOverrideVer(e.target.value)}
              placeholder="例如：2.9.1"
            />
            <div className="flex gap-2">
              <button type="button" className="btn btn-primary flex-1" onClick={() => saveVersionOverride(false)}>
                保存版本
              </button>
              {data.prefs?.version_override && (
                <button type="button" className="btn btn-secondary" onClick={() => saveVersionOverride(true)}>
                  重置
                </button>
              )}
            </div>
          </aside>
        </div>
      ) : (
        <section className="card p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">配置类型</span>
              <select className="select" value={mode} onChange={(e) => setMode(e.target.value as any)}>
                <option value="password">内置密码认证</option>
                <option value="oidc">OIDC 单点登录</option>
                <option value="mcp">MCP 接口</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Homepage 外部访问地址</span>
              <input className="input" value={extUrl} onChange={(e) => setExtUrl(e.target.value)} />
            </label>
            {mode !== 'mcp' ? (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">Session Secret</span>
                  <div className="flex gap-2">
                    <input className="input flex-1" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="留空使用环境变量引用" />
                    <button type="button" className="btn btn-secondary shrink-0" onClick={() => setSecret(randomSecret(32))}>
                      <KeyRound className="w-3.5 h-3.5" />
                      生成
                    </button>
                  </div>
                </label>
                {mode === 'password' ? (
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">登录密码</span>
                    <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="留空使用环境变量引用" />
                  </label>
                ) : (
                  <>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted">OIDC Issuer</span>
                      <input className="input" value={oidcIssuer} onChange={(e) => setOidcIssuer(e.target.value)} placeholder="https://auth.example.com/realms/homepage" />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted">Client ID</span>
                      <input className="input" value={oidcClientId} onChange={(e) => setOidcClientId(e.target.value)} placeholder="homepage" />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-muted">Client Secret</span>
                      <input className="input" type="password" value={oidcClientSecret} onChange={(e) => setOidcClientSecret(e.target.value)} placeholder="留空使用环境变量引用" />
                    </label>
                    <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                      <input type="checkbox" className="accent-accent w-4 h-4" checked={oidcAuto} onChange={(e) => setOidcAuto(e.target.checked)} />
                      自动跳转 OIDC 登录（v2.3.0+）
                    </label>
                  </>
                )}
              </>
            ) : (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">MCP Token</span>
                  <div className="flex gap-2">
                    <input className="input flex-1" type="password" value={mcpToken} onChange={(e) => setMcpToken(e.target.value)} placeholder="留空使用环境变量引用" />
                    <button type="button" className="btn btn-secondary shrink-0" onClick={() => setMcpToken(randomSecret(32))}>
                      <KeyRound className="w-3.5 h-3.5" />
                      生成
                    </button>
                  </div>
                </label>
                <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                  <input type="checkbox" className="accent-accent w-4 h-4" checked={mcpWrite} onChange={(e) => setMcpWrite(e.target.checked)} />
                  允许 MCP 写入配置（默认只读）
                </label>
              </>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">生成的 Compose environment</span>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(composeYaml);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1800);
                }}
              >
                {copied ? <Check className="w-3.5 h-3.5 text-ok" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? '已复制' : '复制 YAML'}
              </button>
            </div>
            <pre className="p-4 rounded-lg bg-surface-2 border border-line font-mono text-xs text-ink overflow-x-auto leading-relaxed">
              {composeYaml}
            </pre>
            <p className="text-[11px] text-subtle">
              已自动转义 Compose 中的 <code>$</code> 符号；留空字段保留环境变量占位引用。
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
