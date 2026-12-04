import React, { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  Globe,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Save,
  Search,
  Server,
  Shield,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import {
  Badge,
  Button,
  Callout,
  cn,
  DiffModal,
  Field,
  Input,
  LoadingBlock,
  Page,
  PageHeader,
  Panel,
  Segmented,
  Select,
  Switch,
  Textarea,
  useConfirm,
} from '@/ui';
import { ColorSwatchPicker } from '@/features/settings/ColorSwatchPicker';

const SECTIONS = [
  { id: 'sec-basic', label: '基础信息', icon: Globe },
  { id: 'sec-appearance', label: '外观与背景', icon: Palette },
  { id: 'sec-behavior', label: '布局与行为', icon: SlidersHorizontal },
  { id: 'sec-quicklaunch', label: '快速启动', icon: Search },
  { id: 'sec-providers', label: '共享 Providers', icon: KeyRound },
  { id: 'sec-kubernetes', label: 'Kubernetes', icon: Server },
  { id: 'sec-account', label: '账号安全', icon: Shield },
] as const;

export function SettingsPage() {
  const { pushToast } = useToast();
  const { auth, setAuth } = useAuth();
  const confirm = useConfirm();

  const [activeAnchor, setActiveAnchor] = useState<string>('sec-basic');
  const [data, setData] = useState<any>(null);
  const [values, setValues] = useState<any>(null);
  const [providerInputs, setProviderInputs] = useState<Record<string, string>>({});
  const [clearProviders, setClearProviders] = useState<string[]>([]);
  const [kube, setKube] = useState<any>(null);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [diffModal, setDiffModal] = useState<{ open: boolean; diff: string; changed: boolean }>({
    open: false,
    diff: '',
    changed: false,
  });

  const [pwdForm, setPwdForm] = useState({
    current_password: '',
    new_username: '',
    new_password: '',
    confirm_password: '',
  });

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const res = await apiFetch<any>('/settings');
      setData(res);
      setValues(res.values);
      setKube(res.kubernetes);
      setProviderInputs({});
      setClearProviders([]);
      setDirty(false);
    } catch (err: any) {
      const msg = err?.message || '加载站点设置失败。';
      setLoadError(msg);
      pushToast({ kind: 'error', message: msg });
    } finally {
      setLoading(false);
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

  // Track active anchor on scroll
  useEffect(() => {
    if (!data) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveAnchor(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: '-80px 0px -65% 0px', threshold: 0 }
    );
    for (const s of SECTIONS) {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [data]);

  if (loading) {
    return (
      <Page>
        <LoadingBlock label="正在加载站点设置…" />
      </Page>
    );
  }

  if (loadError || !data || !values || !kube) {
    return (
      <Page>
        <Callout
          tone="bad"
          title="加载站点设置失败"
          action={
            <Button size="sm" variant="secondary" onClick={load}>
              重试
            </Button>
          }
        >
          {loadError}
        </Callout>
      </Page>
    );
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
      (values.background.saturate !== null && values.background.saturate !== '') ||
      (values.background.brightness !== null && values.background.brightness !== ''));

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
      pushToast({
        kind: 'success',
        message: 'kubernetes.yaml 已保存。',
        undoBackupId: res.backup_id,
        onUndoSuccess: load,
      });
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
    const ok = await confirm({
      title: '注销所有其他设备会话？',
      message: '将立即吊销所有其他浏览器和设备上的管理员登录 Cookie，当前设备会保持登录状态。',
      confirmText: '确认注销',
      danger: true,
    });
    if (!ok) return;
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

  const scrollToSection = (id: string) => {
    setActiveAnchor(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <Page width="wide">
      <PageHeader
        title="站点与安全设置"
        description="管理 Homepage 外观、布局参数、共享 API Providers、Kubernetes 自动发现及控制台管理员安全。"
        actions={
          <div className="flex items-center gap-2">
            {dirty && <Badge tone="warn">未保存修改</Badge>}
            <Button variant="secondary" icon={Eye} disabled={saving} onClick={() => submitSettings(true)}>
              预览变更
            </Button>
            <Button variant="primary" icon={Save} loading={saving} onClick={() => submitSettings(false)}>
              保存设置
            </Button>
          </div>
        }
      />

      <div className="flex flex-col lg:flex-row items-start gap-8">
        {/* Left Sticky Anchor TOC */}
        <aside className="w-full lg:w-[228px] shrink-0 lg:sticky lg:top-[calc(var(--shell-h)+24px)]">
          <nav
            aria-label="设置目录"
            className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0"
          >
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              const active = activeAnchor === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollToSection(s.id)}
                  className={cn(
                    'flex items-center gap-3 h-11 px-3.5 rounded-xl text-[15.5px] whitespace-nowrap cursor-pointer transition-colors text-left',
                    active
                      ? 'bg-accent-soft text-accent font-semibold'
                      : 'text-dim hover:text-fg hover:bg-hover'
                  )}
                >
                  <Icon className="size-[18px] shrink-0" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Single-Column Form Panels */}
        <div className="flex-1 min-w-0 w-full space-y-6 pb-40">
          {/* 1. Basic */}
          <Panel id="sec-basic" title="基础信息" description="站点标题、语言、图标与反向代理地址" icon={Globe}>
            <div className="divide-y divide-line">
              <Field inline label="页面标题" hint="显示在浏览器标签与 Homepage 标题栏">
                <Input
                  className="w-full sm:w-72"
                  value={values.title}
                  onChange={(e) => setVal('title', e.target.value)}
                  placeholder="My Homepage"
                />
              </Field>
              <Field inline label="语言 / Locale" hint="如 zh-Hans、en、ja">
                <div className="w-full sm:w-72">
                  <Input
                    mono
                    className="w-full"
                    list="lang-opts"
                    value={values.language}
                    onChange={(e) => setVal('language', e.target.value)}
                    placeholder="zh-Hans / en"
                  />
                  <datalist id="lang-opts">
                    {opts.languages.map((l: string) => (
                      <option key={l} value={l} />
                    ))}
                  </datalist>
                </div>
              </Field>
              <Field inline label="页面描述" hint="站点 meta description">
                <Input
                  className="w-full sm:w-72"
                  value={values.description}
                  onChange={(e) => setVal('description', e.target.value)}
                />
              </Field>
              <Field inline label="Favicon" hint="完整 URL 或 /images/favicon.png">
                <Input
                  mono
                  className="w-full sm:w-72"
                  value={values.favicon}
                  onChange={(e) => setVal('favicon', e.target.value)}
                  placeholder="/images/favicon.png"
                />
              </Field>
              <Field inline label="PWA Start URL" hint="安装为 PWA 时的默认入口路径">
                <Input
                  mono
                  className="w-full sm:w-72"
                  value={values.startUrl}
                  onChange={(e) => setVal('startUrl', e.target.value)}
                  placeholder="/"
                />
              </Field>
              <Field inline label="反向代理 Base URL" hint="Homepage 对外暴露的根地址">
                <Input
                  mono
                  className="w-full sm:w-72"
                  value={values.base}
                  onChange={(e) => setVal('base', e.target.value)}
                  placeholder="https://homepage.example.com"
                />
              </Field>
            </div>
            <details className="mt-4 rounded-xl border border-line bg-sunken/30 p-3.5">
              <summary className="text-[14.5px] font-medium text-dim cursor-pointer select-none">
                其他高级 settings.yaml 字段
              </summary>
              <Textarea
                mono
                className="mt-2.5"
                rows={6}
                value={values.extra}
                onChange={(e) => setVal('extra', e.target.value)}
                spellCheck={false}
              />
            </details>
          </Panel>

          {/* 2. Appearance & Background */}
          <Panel
            id="sec-appearance"
            title="站点外观与背景"
            description="固定深浅主题、Homepage 主题色板、页头样式及背景图片滤镜"
            icon={Palette}
          >
            <div className="space-y-5">
              <Field inline label="固定主题模式" hint="留空允许首页访客自由切换明暗">
                <Segmented
                  size="sm"
                  value={values.theme || ''}
                  onChange={(v) => setVal('theme', v)}
                  options={[
                    { value: '', label: '跟随访客', icon: Monitor },
                    { value: 'light', label: '浅色', icon: Sun },
                    { value: 'dark', label: '深色', icon: Moon },
                  ]}
                />
              </Field>

              <div className="pt-4 border-t border-line">
                <Field
                  label="Homepage 主题色板"
                  aside={values.color ? <span className="font-mono text-accent">{values.color}</span> : '默认'}
                >
                  <ColorSwatchPicker colors={opts.colors} value={values.color} onChange={(c) => setVal('color', c)} />
                </Field>
              </div>

              <div className="pt-4 border-t border-line divide-y divide-line">
                <Field inline label="页头样式 (headerStyle)">
                  <Select
                    className="w-48"
                    value={values.headerStyle}
                    onChange={(e) => setVal('headerStyle', e.target.value)}
                    options={[
                      { value: '', label: '默认 (underlined)' },
                      { value: 'underlined', label: '下划线 (underlined)' },
                      { value: 'boxed', label: '卡片盒装 (boxed)' },
                      { value: 'clean', label: '极简无框 (clean)' },
                      { value: 'boxedWidgets', label: '仅组件盒装 (boxedWidgets)' },
                    ]}
                  />
                </Field>
                <Field inline label="前缀图标样式 (iconStyle)">
                  <Select
                    className="w-48"
                    value={values.iconStyle}
                    placeholder="默认 (gradient)"
                    options={opts.icon_styles}
                    onChange={(e) => setVal('iconStyle', e.target.value)}
                  />
                </Field>
                <Field inline label="卡片背景模糊 (cardBlur)">
                  <Select
                    className="w-48"
                    value={values.cardBlur}
                    placeholder="关闭"
                    options={opts.card_blurs}
                    onChange={(e) => setVal('cardBlur', e.target.value)}
                  />
                </Field>
                <Field inline label="书签样式 (bookmarksStyle)">
                  <Select
                    className="w-48"
                    value={values.bookmarksStyle}
                    onChange={(e) => setVal('bookmarksStyle', e.target.value)}
                    options={[
                      { value: '', label: '默认' },
                      { value: 'icons', label: '仅图标 (icons)' },
                    ]}
                  />
                </Field>
                <Field inline label="卡片边框 (cardStyle, v2.5+)">
                  <Select
                    className="w-48"
                    value={values.cardStyle}
                    onChange={(e) => setVal('cardStyle', e.target.value)}
                    options={[
                      { value: '', label: '默认' },
                      { value: 'hairline', label: '细线边框 (hairline)' },
                    ]}
                  />
                </Field>
                <Field inline label="指标样式 (blockStyle, v2.5+)">
                  <Select
                    className="w-48"
                    value={values.blockStyle}
                    onChange={(e) => setVal('blockStyle', e.target.value)}
                    options={[
                      { value: '', label: '默认' },
                      { value: 'refined', label: '强调数值 (refined)' },
                    ]}
                  />
                </Field>
                <Field inline label="字体 (font, v2.5+)">
                  <Select
                    className="w-48"
                    value={values.font}
                    onChange={(e) => setVal('font', e.target.value)}
                    options={[
                      { value: '', label: '默认' },
                      { value: 'plex', label: 'IBM Plex Mono' },
                      { value: 'plexData', label: '仅数据使用 Plex Mono' },
                    ]}
                  />
                </Field>
              </div>

              <div className="pt-4 border-t border-line space-y-3">
                <div className="eyebrow">背景图片与滤镜</div>
                {hasBgCompatConflict && (
                  <Callout tone="warn" title="效果冲突提示">
                    Homepage 官方说明 <code>cardBlur</code> 与背景 <code>blur / saturate / brightness</code> 不兼容，建议二选一。
                  </Callout>
                )}
                <Field label="背景图片地址">
                  <Input
                    mono
                    value={values.background.image}
                    onChange={(e) => setBg('image', e.target.value)}
                    placeholder="https://example.com/bg.jpg 或 /images/bg.jpg"
                  />
                </Field>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Field label="背景模糊">
                    <Select
                      value={values.background.blur_mode}
                      onChange={(e) => setBg('blur_mode', e.target.value)}
                    >
                      <option value="__unset__">未配置</option>
                      <option value="__empty__">明确无模糊</option>
                      {opts.background_blurs.map((b: string) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="透明度 (0–100)">
                    <Input
                      mono
                      type="number"
                      min={0}
                      max={100}
                      value={values.background.opacity ?? ''}
                      onChange={(e) => setBg('opacity', e.target.value === '' ? null : Number(e.target.value))}
                    />
                  </Field>
                  <Field label="饱和度 (0–200)">
                    <Input
                      mono
                      type="number"
                      min={0}
                      max={200}
                      value={values.background.saturate ?? ''}
                      onChange={(e) => setBg('saturate', e.target.value === '' ? null : Number(e.target.value))}
                    />
                  </Field>
                  <Field label="亮度 (0–200)">
                    <Input
                      mono
                      type="number"
                      min={0}
                      max={200}
                      value={values.background.brightness ?? ''}
                      onChange={(e) => setBg('brightness', e.target.value === '' ? null : Number(e.target.value))}
                    />
                  </Field>
                </div>
                {values.background.image && values.background.image.startsWith('http') && (
                  <div className="relative h-36 rounded-xl overflow-hidden border border-line bg-sunken">
                    <img src={values.background.image} alt="背景预览" className="size-full object-cover" />
                    <Badge className="absolute bottom-2 left-2 bg-raised/90">背景预览</Badge>
                  </div>
                )}
              </div>
            </div>
          </Panel>

          {/* 3. Layout & Behavior */}
          <Panel
            id="sec-behavior"
            title="布局与页面行为"
            description="控制列数上限、链接打开方式与全局开关"
            icon={SlidersHorizontal}
          >
            <div className="divide-y divide-line">
              <Field inline label="默认链接打开方式 (target)">
                <Select
                  className="w-44"
                  value={values.target}
                  onChange={(e) => setVal('target', e.target.value)}
                  options={[
                    { value: '', label: '默认' },
                    { value: '_blank', label: '_blank（新标签）' },
                    { value: '_self', label: '_self（当前页）' },
                    { value: '_top', label: '_top' },
                  ]}
                />
              </Field>
              <Field inline label="状态监控样式 (statusStyle)">
                <Select
                  className="w-44"
                  value={values.statusStyle}
                  placeholder="默认（延迟/状态文本）"
                  options={opts.status_styles}
                  onChange={(e) => setVal('statusStyle', e.target.value)}
                />
              </Field>
              <Field inline label="服务最大列数 (1–8)" hint="maxGroupColumns">
                <Input
                  mono
                  className="w-28"
                  type="number"
                  min={1}
                  max={8}
                  value={values.maxGroupColumns ?? ''}
                  onChange={(e) =>
                    setVal('maxGroupColumns', e.target.value === '' ? null : Number(e.target.value))
                  }
                />
              </Field>
              <Field inline label="书签最大列数 (1–8)" hint="maxBookmarkGroupColumns">
                <Input
                  mono
                  className="w-28"
                  type="number"
                  min={1}
                  max={8}
                  value={values.maxBookmarkGroupColumns ?? ''}
                  onChange={(e) =>
                    setVal('maxBookmarkGroupColumns', e.target.value === '' ? null : Number(e.target.value))
                  }
                />
              </Field>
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
                <Field key={k} inline label={title} hint={desc}>
                  <Switch checked={Boolean(values[k])} onChange={(next) => setVal(k, next)} />
                </Field>
              ))}
            </div>
          </Panel>

          {/* 4. Quick Launch */}
          <Panel
            id="sec-quicklaunch"
            title="快速启动 Quick Launch"
            description="在首页直接键入字符以搜索服务、联网搜索或打开 URL"
            icon={Search}
          >
            <div className="divide-y divide-line">
              <Field inline label="关闭 Quick Launch" hint="开启后禁用首页直接键入搜索功能">
                <Switch checked={Boolean(values.quicklaunch.disabled)} onChange={(next) => setQl('disabled', next)} />
              </Field>
              <Field inline label="搜索提供商">
                <Select
                  className="w-52"
                  value={values.quicklaunch.provider}
                  placeholder="继承 Search Widget / 默认"
                  options={opts.quicklaunch_providers}
                  onChange={(e) => setQl('provider', e.target.value)}
                />
              </Field>
              <Field inline label="移动端触发按钮位置">
                <Select
                  className="w-52"
                  value={values.quicklaunch.mobileButtonPosition}
                  placeholder="不显示"
                  options={opts.mobile_button_positions}
                  onChange={(e) => setQl('mobileButtonPosition', e.target.value)}
                />
              </Field>

              {values.quicklaunch.provider === 'custom' && (
                <div className="py-3 space-y-3">
                  <Field label="自定义搜索 URL" required>
                    <Input
                      mono
                      value={values.quicklaunch.url}
                      onChange={(e) => setQl('url', e.target.value)}
                      placeholder="https://search.example.com/?q="
                    />
                  </Field>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="搜索建议 URL">
                      <Input
                        mono
                        value={values.quicklaunch.suggestionUrl}
                        onChange={(e) => setQl('suggestionUrl', e.target.value)}
                      />
                    </Field>
                    <Field label="打开方式">
                      <Select
                        value={values.quicklaunch.target}
                        onChange={(e) => setQl('target', e.target.value)}
                        options={[
                          { value: '', label: '默认' },
                          { value: '_blank', label: '_blank' },
                          { value: '_self', label: '_self' },
                        ]}
                      />
                    </Field>
                  </div>
                </div>
              )}

              {(
                [
                  ['searchDescriptions', '同时搜索服务描述'],
                  ['hideInternetSearch', '隐藏联网搜索'],
                  ['showSearchSuggestions', '显示搜索建议'],
                  ['hideVisitURL', '隐藏直接访问 URL'],
                ] as const
              ).map(([k, label]) => (
                <Field key={k} inline label={label}>
                  <Switch checked={Boolean(values.quicklaunch[k])} onChange={(next) => setQl(k, next)} />
                </Field>
              ))}
            </div>
          </Panel>

          {/* 5. Providers */}
          <Panel
            id="sec-providers"
            title="共享 API Providers"
            description="集中配置 OpenWeatherMap、Finnhub、Longhorn 等共享凭据；已保存值不会明文回显，支持单独清除。"
            icon={KeyRound}
          >
            <div className="divide-y divide-line">
              {opts.known_providers.map((p: any) => {
                const saved = Boolean(values.providers_saved?.[p.id]);
                const clearing = clearProviders.includes(p.id);
                return (
                  <Field
                    key={p.id}
                    inline
                    label={
                      <span className="inline-flex items-center gap-2">
                        <span>{p.label}</span>
                        {saved && (
                          <button
                            type="button"
                            onClick={() => {
                              setClearProviders((prev) =>
                                prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                              );
                              setDirty(true);
                            }}
                            className={cn(
                              'text-[13px] font-normal cursor-pointer',
                              clearing ? 'text-bad font-medium' : 'text-accent hover:underline'
                            )}
                          >
                            {clearing ? '保存时将清除（撤销）' : '已保存 · 清除'}
                          </button>
                        )}
                      </span>
                    }
                    hint={p.help}
                  >
                    <Input
                      mono
                      className="w-56 sm:w-64"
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
                  </Field>
                );
              })}
            </div>
          </Panel>

          {/* 6. Kubernetes */}
          <Panel
            id="sec-kubernetes"
            title="Kubernetes 集成"
            description="独立保存至 kubernetes.yaml，可视化配置 Ingress / Traefik / Gateway API 自动发现。"
            icon={Server}
            footer={
              <Button type="submit" form="settings-kube-form" variant="primary" icon={Save} loading={saving}>
                保存 Kubernetes 配置
              </Button>
            }
          >
            <form id="settings-kube-form" onSubmit={saveKubernetes} className="space-y-4">
              <div className="divide-y divide-line">
                <Field inline label="连接模式 (mode)">
                  <Select
                    className="w-60"
                    value={kube.mode}
                    onChange={(e) => setKube({ ...kube, mode: e.target.value })}
                    options={[
                      { value: 'disabled', label: '未启用 (disabled)' },
                      { value: 'cluster', label: '集群内 ServiceAccount (cluster)' },
                      { value: 'default', label: 'kubeconfig 默认上下文 (default)' },
                    ]}
                  />
                </Field>
                {kube.mode !== 'disabled' &&
                  (
                    [
                      ['ingress', '启用 Ingress 发现'],
                      ['traefik', '启用 Traefik IngressRoute'],
                      ['gateway', '启用 Gateway API'],
                    ] as const
                  ).map(([k, label]) => (
                    <Field key={k} inline label={label}>
                      <Switch checked={Boolean(kube[k])} onChange={(next) => setKube({ ...kube, [k]: next })} />
                    </Field>
                  ))}
              </div>
              <Field label="其他 kubernetes.yaml 字段（可选）">
                <Textarea
                  mono
                  rows={4}
                  value={kube.extra}
                  onChange={(e) => setKube({ ...kube, extra: e.target.value })}
                  spellCheck={false}
                />
              </Field>
            </form>
          </Panel>

          {/* 7. Account & Security */}
          <Panel
            id="sec-account"
            title="账号安全"
            description="修改后台管理员账号密码，或吊销其他设备上的登录会话。"
            icon={Shield}
          >
            <div className="space-y-6">
              {auth?.legacy_env_auth && (
                <Callout tone="warn">
                  当前实例仍通过旧版环境变量（<code>ADMIN_PASSWORD</code>）提供凭据，请先从 Compose 移除旧环境变量后即可在此修改密码。
                </Callout>
              )}

              <form onSubmit={handlePasswordChange} className="space-y-3.5 max-w-md">
                <Field label="当前密码" required>
                  <Input
                    type="password"
                    required
                    value={pwdForm.current_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                    autoComplete="current-password"
                  />
                </Field>
                <Field label={`新用户名（留空保持 ${auth?.username || 'admin'}）`}>
                  <Input
                    value={pwdForm.new_username}
                    onChange={(e) => setPwdForm({ ...pwdForm, new_username: e.target.value })}
                    placeholder={auth?.username}
                  />
                </Field>
                <Field label="新密码（至少 10 位）" required>
                  <Input
                    type="password"
                    required
                    minLength={10}
                    maxLength={72}
                    value={pwdForm.new_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                    autoComplete="new-password"
                  />
                </Field>
                <Field label="确认新密码" required>
                  <Input
                    type="password"
                    required
                    minLength={10}
                    maxLength={72}
                    value={pwdForm.confirm_password}
                    onChange={(e) => setPwdForm({ ...pwdForm, confirm_password: e.target.value })}
                    autoComplete="new-password"
                  />
                </Field>
                <Button type="submit" variant="primary" loading={saving} disabled={auth?.legacy_env_auth}>
                  更新管理员凭据
                </Button>
              </form>

              <div className="pt-5 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-[15.5px] font-medium text-fg">注销所有其他设备会话</div>
                  <div className="text-[14px] text-dim mt-0.5">
                    吊销所有其他浏览器上的管理员登录 Cookie（当前设备保持登录）。修改密码时也会自动执行。
                  </div>
                </div>
                <Button variant="outline-danger" icon={LogOut} disabled={saving} onClick={handleRevokeSessions}>
                  注销其他会话
                </Button>
              </div>
            </div>
          </Panel>
        </div>
      </div>

      {/* Sticky Bottom Unsaved Changes Bar */}
      {dirty && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[min(640px,calc(100vw-24px))] bg-raised border border-line-2 rounded-2xl shadow-overlay px-5 py-3 flex flex-wrap items-center justify-between gap-3 animate-rise">
          <div className="flex items-center gap-2.5 text-[15px] text-fg">
            <Badge tone="warn" dot>
              未保存修改
            </Badge>
            <span className="text-dim hidden sm:inline">settings.yaml 有待保存的更改</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button size="sm" variant="ghost" disabled={saving} onClick={load}>
              放弃修改
            </Button>
            <Button size="sm" variant="secondary" icon={Eye} disabled={saving} onClick={() => submitSettings(true)}>
              预览变更
            </Button>
            <Button size="sm" variant="primary" icon={Save} loading={saving} onClick={() => submitSettings(false)}>
              保存
            </Button>
          </div>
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
    </Page>
  );
}
