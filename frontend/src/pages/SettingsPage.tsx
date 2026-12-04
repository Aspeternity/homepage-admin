import React, { useCallback, useEffect, useState } from 'react';
import { Eye, KeyRound, LogOut, Monitor, Moon, Save, Shield, Sun } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { DiffModal } from '@/components/DiffModal';
import { Switch } from '@/components/Switch';
import { ColorSwatchPicker } from '@/components/ColorSwatchPicker';

type SectionKey = 'basic' | 'appearance' | 'behavior' | 'quicklaunch' | 'providers' | 'kubernetes' | 'account';

export function SettingsPage() {
  const { pushToast } = useToast();
  const { auth, setAuth } = useAuth();
  const [section, setSection] = useState<SectionKey>('basic');
  const [data, setData] = useState<any>(null);
  const [values, setValues] = useState<any>(null);
  const [providerInputs, setProviderInputs] = useState<Record<string, string>>({});
  const [clearProviders, setClearProviders] = useState<string[]>([]);
  const [kube, setKube] = useState<any>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [diffModal, setDiffModal] = useState<{ open: boolean; diff: string; changed: boolean }>({
    open: false,
    diff: '',
    changed: false,
  });

  // Account password form
  const [pwdForm, setPwdForm] = useState({
    current_password: '',
    new_username: '',
    new_password: '',
    confirm_password: '',
  });

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<any>('/settings');
      setData(res);
      setValues(res.values);
      setKube(res.kubernetes);
      setProviderInputs({});
      setClearProviders([]);
      setDirty(false);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '加载站点设置失败。' });
    }
  }, [pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  // Warn before leaving page with unsaved edits
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  if (!data || !values || !kube) {
    return <div className="h-64 card animate-pulse bg-surface-2" />;
  }

  const opts = data.options;
  const setVal = (key: string, val: any) => {
    setValues((prev: any) => ({ ...prev, [key]: val }));
    setDirty(true);
  };
  const setBg = (key: string, val: any) => {
    setValues((prev: any) => ({ ...prev, background: { ...prev.background, [key]: val } }));
    setDirty(true);
  };
  const setQl = (key: string, val: any) => {
    setValues((prev: any) => ({ ...prev, quicklaunch: { ...prev.quicklaunch, [key]: val } }));
    setDirty(true);
  };

  const hasBgCompatConflict =
    Boolean(values.cardBlur) &&
    ((values.background.blur_mode &&
      values.background.blur_mode !== '__unset__' &&
      values.background.blur_mode !== '__empty__') ||
      values.background.saturate !== null && values.background.saturate !== '' ||
      values.background.brightness !== null && values.background.brightness !== '');

  const submitSettings = async (dryRun: boolean) => {
    setSaving(true);
    try {
      const body = {
        revision: data.revision,
        ...values,
        maxGroupColumns: values.maxGroupColumns === '' ? null : values.maxGroupColumns,
        maxBookmarkGroupColumns: values.maxBookmarkGroupColumns === '' ? null : values.maxBookmarkGroupColumns,
        background: {
          ...values.background,
          opacity: values.background.opacity === '' ? null : values.background.opacity,
          saturate: values.background.saturate === '' ? null : values.background.saturate,
          brightness: values.background.brightness === '' ? null : values.background.brightness,
        },
        providers: providerInputs,
        clear_providers: clearProviders,
        dry_run: dryRun,
      };
      const res = await apiFetch<any>('/settings', { method: 'PUT', body });
      if (dryRun) {
        setDiffModal({ open: true, diff: res.diff, changed: res.changed });
      } else {
        setDiffModal({ open: false, diff: '', changed: false });
        setData(res);
        setValues(res.values);
        setProviderInputs({});
        setClearProviders([]);
        setDirty(false);
        pushToast({
          kind: 'success',
          message: res.changed ? '站点设置已保存。' : '没有实际变化。',
          undoBackupId: res.backup_id,
          onUndoSuccess: load,
        });
      }
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存设置失败。' });
    } finally {
      setSaving(false);
    }
  };

  const saveKubernetes = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<any>('/settings/kubernetes', {
        method: 'PUT',
        body: { revision: data.kubernetes_revision, ...kube },
      });
      setData(res);
      setKube(res.kubernetes);
      pushToast({ kind: 'success', message: 'kubernetes.yaml 已保存。', undoBackupId: res.backup_id, onUndoSuccess: load });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存 Kubernetes 设置失败。' });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<any>('/auth/password', { method: 'POST', body: pwdForm });
      setAuth(res);
      setPwdForm({ current_password: '', new_username: '', new_password: '', confirm_password: '' });
      pushToast({ kind: 'success', message: res.message || '账号凭据已更新。' });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '更新密码失败。' });
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeSessions = async () => {
    setSaving(true);
    try {
      const res = await apiFetch<any>('/auth/revoke-sessions', { method: 'POST' });
      setAuth(res);
      pushToast({ kind: 'success', message: res.message || '已吊销其他设备会话。' });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '操作失败。' });
    } finally {
      setSaving(false);
    }
  };

  const tabs: [SectionKey, string][] = [
    ['basic', '基础信息'],
    ['appearance', '外观与背景'],
    ['behavior', '页面行为'],
    ['quicklaunch', '快速启动'],
    ['providers', '共享 Providers'],
    ['kubernetes', 'Kubernetes'],
    ['account', '管理员安全'],
  ];

  const isSettingsSection = section !== 'kubernetes' && section !== 'account';

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">站点与安全设置</h1>
          <p className="text-xs text-muted mt-0.5">
            管理 <code>settings.yaml</code>、共享 API Providers、<code>kubernetes.yaml</code> 以及后台管理员安全
          </p>
        </div>
        {isSettingsSection && (
          <div className="flex items-center gap-2">
            {dirty && <span className="badge badge-warn">有未保存修改</span>}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => submitSettings(true)}
            >
              <Eye className="w-3.5 h-3.5" />
              预览 Diff
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving}
              onClick={() => submitSettings(false)}
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? '保存中…' : '保存设置'}
            </button>
          </div>
        )}
      </header>

      <nav className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-line" aria-label="设置分区">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSection(key)}
            className={`px-3 py-2 text-xs font-medium rounded-t-lg border-b-2 whitespace-nowrap transition-colors ${
              section === key
                ? 'border-accent text-accent bg-accent-soft/40'
                : 'border-transparent text-muted hover:text-ink hover:bg-surface-2/60'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {section === 'basic' && (
        <section className="card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">页面标题</span>
              <input className="input" value={values.title} onChange={(e) => setVal('title', e.target.value)} placeholder="My Homepage" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">语言 / Locale</span>
              <input className="input" list="lang-opts" value={values.language} onChange={(e) => setVal('language', e.target.value)} placeholder="zh-Hans / en" />
              <datalist id="lang-opts">
                {opts.languages.map((l: string) => <option key={l} value={l} />)}
              </datalist>
            </label>
            <label className="sm:col-span-2 block space-y-1.5">
              <span className="text-xs font-medium text-muted">页面描述</span>
              <input className="input" value={values.description} onChange={(e) => setVal('description', e.target.value)} />
            </label>
            <label className="sm:col-span-2 block space-y-1.5">
              <span className="text-xs font-medium text-muted">Favicon</span>
              <input className="input" value={values.favicon} onChange={(e) => setVal('favicon', e.target.value)} placeholder="https://example.com/favicon.ico 或 /images/favicon.png" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">PWA Start URL</span>
              <input className="input" value={values.startUrl} onChange={(e) => setVal('startUrl', e.target.value)} placeholder="/" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">反向代理 Base URL</span>
              <input className="input" value={values.base} onChange={(e) => setVal('base', e.target.value)} placeholder="https://homepage.example.com" />
            </label>
          </div>
          <details className="card p-3 bg-surface-2/30">
            <summary className="text-xs font-medium text-muted cursor-pointer">其他高级 settings.yaml 字段</summary>
            <textarea
              className="textarea font-mono text-xs mt-2.5"
              rows={8}
              value={values.extra}
              onChange={(e) => setVal('extra', e.target.value)}
              spellCheck={false}
            />
          </details>
        </section>
      )}

      {section === 'appearance' && (
        <div className="space-y-4">
          <section className="card p-5 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-ink">Homepage 主题与配色</h2>
              <p className="text-xs text-muted mt-0.5">可视化选择固定深浅主题与 Tailwind 主题色板</p>
            </div>

            {/* Visual Theme Cards */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-muted">固定主题模式</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    ['', '跟随用户切换', '允许首页访客自由切换明暗', Monitor, 'from-slate-200 via-white to-slate-900'],
                    ['light', '浅色模式 (light)', '固定高亮浅色仪表盘', Sun, 'from-slate-50 to-slate-200'],
                    ['dark', '深色模式 (dark)', '固定沉浸暗色仪表盘', Moon, 'from-slate-900 to-indigo-950'],
                  ] as const
                ).map(([val, title, desc, Icon, grad]) => {
                  const active = values.theme === val;
                  return (
                    <button
                      key={val || 'auto'}
                      type="button"
                      onClick={() => setVal('theme', val)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        active
                          ? 'border-accent bg-accent-soft/50 ring-2 ring-accent/20'
                          : 'border-line bg-surface-2/40 hover:border-line-strong'
                      }`}
                    >
                      <div className={`h-11 rounded-lg bg-gradient-to-br ${grad} border border-black/10 dark:border-white/10 mb-2.5 p-2 flex items-end justify-between`}>
                        <span className="w-8 h-2 rounded-full bg-indigo-500/70" />
                        <Icon className={`w-3.5 h-3.5 ${val === 'light' ? 'text-slate-700' : 'text-white/80'}`} />
                      </div>
                      <div className="text-xs font-semibold text-ink">{title}</div>
                      <div className="text-[11px] text-muted mt-0.5">{desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Swatch Picker */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-muted">
                Homepage Tailwind 配色 {values.color && <code className="ml-1 text-accent">{values.color}</code>}
              </span>
              <ColorSwatchPicker colors={opts.colors} value={values.color} onChange={(c) => setVal('color', c)} />
            </div>

            {/* Visual Header Style Picker */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-muted">页头样式 (headerStyle)</span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  ['', '默认', 'underlined'],
                  ['underlined', '下划线', 'underlined'],
                  ['boxed', '卡片盒装', 'boxed'],
                  ['clean', '极简无框', 'clean'],
                  ['boxedWidgets', '仅组件盒装', 'boxedWidgets'],
                ].map(([val, title, code]) => {
                  const active = values.headerStyle === val;
                  return (
                    <button
                      key={val || 'default'}
                      type="button"
                      onClick={() => setVal('headerStyle', val)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'border-accent bg-accent-soft/50 ring-2 ring-accent/20'
                          : 'border-line bg-surface-2/40 hover:border-line-strong'
                      }`}
                    >
                      <div className="text-xs font-semibold text-ink">{title}</div>
                      <div className="text-[10.5px] text-subtle font-mono mt-0.5">{code}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-line">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">前缀图标样式</span>
                <select className="select" value={values.iconStyle} onChange={(e) => setVal('iconStyle', e.target.value)}>
                  <option value="">默认 (gradient)</option>
                  {opts.icon_styles.map((i: string) => <option key={i} value={i}>{i}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">卡片背景模糊 (cardBlur)</span>
                <select className="select" value={values.cardBlur} onChange={(e) => setVal('cardBlur', e.target.value)}>
                  <option value="">关闭</option>
                  {opts.card_blurs.map((b: string) => <option key={b} value={b}>{b}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">书签样式</span>
                <select className="select" value={values.bookmarksStyle} onChange={(e) => setVal('bookmarksStyle', e.target.value)}>
                  <option value="">默认</option>
                  <option value="icons">仅图标 (icons)</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">卡片边框 (v2.5+)</span>
                <select className="select" value={values.cardStyle} onChange={(e) => setVal('cardStyle', e.target.value)}>
                  <option value="">默认</option>
                  <option value="hairline">细线边框 (hairline)</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">指标样式 (v2.5+)</span>
                <select className="select" value={values.blockStyle} onChange={(e) => setVal('blockStyle', e.target.value)}>
                  <option value="">默认</option>
                  <option value="refined">强调数值 (refined)</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">字体 (v2.5+)</span>
                <select className="select" value={values.font} onChange={(e) => setVal('font', e.target.value)}>
                  <option value="">默认</option>
                  <option value="plex">IBM Plex Mono</option>
                  <option value="plexData">仅数据使用 Plex Mono</option>
                </select>
              </label>
            </div>
          </section>

          <section className="card p-5 space-y-4">
            <h2 className="text-sm font-semibold text-ink">背景图片与滤镜</h2>
            {hasBgCompatConflict && (
              <div className="text-xs px-3 py-2 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                效果冲突提示：Homepage 官方说明 <code>cardBlur</code> 与背景 <code>blur / saturate / brightness</code> 不兼容，建议二选一。
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="sm:col-span-2 lg:col-span-4 block space-y-1.5">
                <span className="text-xs font-medium text-muted">背景图片地址</span>
                <input
                  className="input"
                  value={values.background.image}
                  onChange={(e) => setBg('image', e.target.value)}
                  placeholder="https://example.com/bg.jpg 或 /images/bg.jpg"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">背景模糊</span>
                <select className="select" value={values.background.blur_mode} onChange={(e) => setBg('blur_mode', e.target.value)}>
                  <option value="__unset__">未配置</option>
                  <option value="__empty__">明确无模糊 (blur: "")</option>
                  {opts.background_blurs.map((b: string) => <option key={b} value={b}>{b}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">透明度 (0–100)</span>
                <input className="input" type="number" min={0} max={100} value={values.background.opacity ?? ''} onChange={(e) => setBg('opacity', e.target.value === '' ? null : Number(e.target.value))} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">饱和度 (0–200)</span>
                <input className="input" type="number" min={0} max={200} value={values.background.saturate ?? ''} onChange={(e) => setBg('saturate', e.target.value === '' ? null : Number(e.target.value))} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">亮度 (0–200)</span>
                <input className="input" type="number" min={0} max={200} value={values.background.brightness ?? ''} onChange={(e) => setBg('brightness', e.target.value === '' ? null : Number(e.target.value))} />
              </label>
            </div>
            {values.background.image && values.background.image.startsWith('http') && (
              <div className="relative h-36 rounded-lg overflow-hidden border border-line bg-surface-2">
                <img src={values.background.image} alt="背景预览" className="w-full h-full object-cover" />
                <span className="absolute bottom-2 left-2 badge bg-black/60 text-white border-0">背景预览</span>
              </div>
            )}
          </section>
        </div>
      )}

      {section === 'behavior' && (
        <section className="card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">默认链接打开方式</span>
              <select className="select" value={values.target} onChange={(e) => setVal('target', e.target.value)}>
                <option value="">默认</option>
                <option value="_blank">_blank（新标签）</option>
                <option value="_self">_self（当前页）</option>
                <option value="_top">_top</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">状态监控样式</span>
              <select className="select" value={values.statusStyle} onChange={(e) => setVal('statusStyle', e.target.value)}>
                <option value="">默认（延迟/状态文本）</option>
                {opts.status_styles.map((s: string) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">服务最大列数 (1–8)</span>
              <input className="input" type="number" min={1} max={8} value={values.maxGroupColumns ?? ''} onChange={(e) => setVal('maxGroupColumns', e.target.value === '' ? null : Number(e.target.value))} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">书签最大列数 (1–8)</span>
              <input className="input" type="number" min={1} max={8} value={values.maxBookmarkGroupColumns ?? ''} onChange={(e) => setVal('maxBookmarkGroupColumns', e.target.value === '' ? null : Number(e.target.value))} />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(
              [
                ['fullWidth', '全宽布局', '让 Homepage 占满整个视口宽度'],
                ['useEqualHeights', '全局等高卡片', '同一行服务卡片高度一致'],
                ['groupsInitiallyCollapsed', '分组默认折叠', '加载时默认折叠所有分组'],
                ['disableCollapse', '禁用分组折叠', '关闭服务与书签的折叠功能'],
                ['showStats', '默认展开容器统计', '全局显示 Docker / Proxmox stats'],
                ['hideErrors', '隐藏 Widget 错误', '接口异常时不显示错误卡片'],
                ['hideVersion', '隐藏底部版本号', '隐藏 Homepage 页脚版本'],
                ['disableUpdateCheck', '关闭更新检查', '不再连接 GitHub 检查新版本'],
                ['disableIndexing', '禁止搜索引擎索引', '输出 noindex / nofollow'],
              ] as const
            ).map(([k, title, desc]) => (
              <div key={k} className="p-3 rounded-xl border border-line bg-surface-2/35 hover:border-line-strong transition-colors">
                <Switch checked={Boolean(values[k])} label={title} description={desc} onChange={(next) => setVal(k, next)} />
              </div>
            ))}
          </div>
        </section>
      )}

      {section === 'quicklaunch' && (
        <section className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-ink">快速启动 Quick Launch</h2>
              <p className="text-xs text-muted mt-0.5">在首页直接键入字符以搜索服务、联网搜索或打开 URL</p>
            </div>
            <Switch
              checked={Boolean(values.quicklaunch.disabled)}
              label="关闭 Quick Launch"
              onChange={(next) => setQl('disabled', next)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">搜索提供商</span>
              <select className="select" value={values.quicklaunch.provider} onChange={(e) => setQl('provider', e.target.value)}>
                <option value="">继承 Search Widget / 默认</option>
                {opts.quicklaunch_providers.map((p: string) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">移动端触发按钮位置</span>
              <select className="select" value={values.quicklaunch.mobileButtonPosition} onChange={(e) => setQl('mobileButtonPosition', e.target.value)}>
                <option value="">不显示</option>
                {opts.mobile_button_positions.map((p: string) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            {values.quicklaunch.provider === 'custom' && (
              <>
                <label className="sm:col-span-2 block space-y-1.5">
                  <span className="text-xs font-medium text-muted">自定义搜索 URL *</span>
                  <input className="input" value={values.quicklaunch.url} onChange={(e) => setQl('url', e.target.value)} placeholder="https://search.example.com/?q=" />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">搜索建议 URL</span>
                  <input className="input" value={values.quicklaunch.suggestionUrl} onChange={(e) => setQl('suggestionUrl', e.target.value)} />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-muted">打开方式</span>
                  <select className="select" value={values.quicklaunch.target} onChange={(e) => setQl('target', e.target.value)}>
                    <option value="">默认</option>
                    <option value="_blank">_blank</option>
                    <option value="_self">_self</option>
                  </select>
                </label>
              </>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                ['searchDescriptions', '同时搜索服务描述'],
                ['hideInternetSearch', '隐藏联网搜索'],
                ['showSearchSuggestions', '显示搜索建议'],
                ['hideVisitURL', '隐藏直接访问 URL'],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="p-3 rounded-xl border border-line bg-surface-2/35">
                <Switch checked={Boolean(values.quicklaunch[k])} label={label} onChange={(next) => setQl(k, next)} />
              </div>
            ))}
          </div>
        </section>
      )}

      {section === 'providers' && (
        <section className="card p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">共享 API Providers（settings.yaml → providers）</h2>
            <p className="text-xs text-muted mt-0.5">
              集中配置 OpenWeatherMap、Finnhub、Longhorn 等共享凭据，已保存值不会明文回显，支持单独清除。
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {opts.known_providers.map((p: any) => {
              const saved = Boolean(values.providers_saved?.[p.id]);
              const clearing = clearProviders.includes(p.id);
              return (
                <div key={p.id} className="p-3.5 rounded-lg border border-line bg-surface-2/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">{p.label}</span>
                    {saved && (
                      <button
                        type="button"
                        onClick={() => {
                          setClearProviders((prev) =>
                            prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                          );
                          setDirty(true);
                        }}
                        className={`text-[11px] flex items-center gap-1 ${
                          clearing ? 'text-danger font-medium' : 'text-accent hover:underline'
                        }`}
                      >
                        <KeyRound className="w-3 h-3" />
                        {clearing ? '保存时将清除（撤销）' : '已配置 · 清除'}
                      </button>
                    )}
                  </div>
                  <input
                    className="input h-8 text-xs"
                    type="password"
                    disabled={clearing}
                    value={providerInputs[p.id] || ''}
                    onChange={(e) => {
                      setProviderInputs((prev) => ({ ...prev, [p.id]: e.target.value }));
                      setDirty(true);
                    }}
                    placeholder={
                      saved
                        ? clearing
                          ? '保存时将清除此凭据'
                          : '已保存；留空保持原值'
                        : p.placeholder
                    }
                    autoComplete="new-password"
                  />
                  <p className="text-[11px] text-subtle">{p.help}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {section === 'kubernetes' && (
        <form onSubmit={saveKubernetes} className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-ink">Kubernetes 集成（kubernetes.yaml）</h2>
              <p className="text-xs text-muted mt-0.5">可视化配置 Homepage 的 Kubernetes Ingress / Gateway 自动发现</p>
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save className="w-3.5 h-3.5" />
              保存 Kubernetes 配置
            </button>
          </div>
          <label className="block space-y-1.5 max-w-xs">
            <span className="text-xs font-medium text-muted">连接模式 (mode)</span>
            <select
              className="select"
              value={kube.mode}
              onChange={(e) => setKube({ ...kube, mode: e.target.value })}
            >
              <option value="disabled">未启用 (disabled)</option>
              <option value="cluster">集群内 ServiceAccount (cluster)</option>
              <option value="default">kubeconfig 默认上下文 (default)</option>
            </select>
          </label>
          {kube.mode !== 'disabled' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  ['ingress', '启用 Ingress 发现'],
                  ['traefik', '启用 Traefik IngressRoute'],
                  ['gateway', '启用 Gateway API'],
                ] as const
              ).map(([k, label]) => (
                <div key={k} className="p-3 rounded-xl border border-line bg-surface-2/35">
                  <Switch checked={Boolean(kube[k])} label={label} onChange={(next) => setKube({ ...kube, [k]: next })} />
                </div>
              ))}
            </div>
          )}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">其他 kubernetes.yaml 字段（可选）</span>
            <textarea
              className="textarea font-mono text-xs"
              rows={5}
              value={kube.extra}
              onChange={(e) => setKube({ ...kube, extra: e.target.value })}
              spellCheck={false}
            />
          </label>
        </form>
      )}

      {section === 'account' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form onSubmit={handlePasswordChange} className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-accent" />
              <h2 className="text-sm font-semibold text-ink">修改管理员账号与密码</h2>
            </div>
            {auth?.legacy_env_auth && (
              <div className="text-xs px-3 py-2 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                当前实例仍通过旧版环境变量（ADMIN_PASSWORD）提供凭据，请先从 Compose 移除旧环境变量后即可在此修改密码。
              </div>
            )}
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">当前密码 *</span>
              <input
                className="input"
                type="password"
                required
                value={pwdForm.current_password}
                onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                autoComplete="current-password"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">新用户名（留空保持 {auth?.username}）</span>
              <input
                className="input"
                value={pwdForm.new_username}
                onChange={(e) => setPwdForm({ ...pwdForm, new_username: e.target.value })}
                placeholder={auth?.username}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">新密码（至少 10 位）*</span>
              <input
                className="input"
                type="password"
                required
                minLength={10}
                maxLength={72}
                value={pwdForm.new_password}
                onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                autoComplete="new-password"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">确认新密码 *</span>
              <input
                className="input"
                type="password"
                required
                minLength={10}
                maxLength={72}
                value={pwdForm.confirm_password}
                onChange={(e) => setPwdForm({ ...pwdForm, confirm_password: e.target.value })}
                autoComplete="new-password"
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={saving || auth?.legacy_env_auth}>
              更新凭据
            </button>
          </form>

          <section className="card p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-ink">会话管理</h2>
            <p className="text-xs text-muted leading-relaxed">
              吊销所有其他浏览器和设备上的管理员登录 Cookie（当前设备保持登录状态）。修改密码时也会自动执行会话吊销。
            </p>
            <button type="button" className="btn btn-danger-outline" disabled={saving} onClick={handleRevokeSessions}>
              <LogOut className="w-3.5 h-3.5" />
              吊销其他设备会话
            </button>
          </section>
        </div>
      )}

      <DiffModal
        open={diffModal.open}
        title="settings.yaml 保存前变更预览"
        diff={diffModal.diff}
        changed={diffModal.changed}
        loading={saving}
        onConfirm={() => submitSettings(false)}
        onClose={() => setDiffModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
