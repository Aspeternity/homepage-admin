import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  PanelTop,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { InfoWidgetCatalogItem, InfoWidgetItem } from '@/types';
import { SlideOver } from '@/components/SlideOver';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Switch } from '@/components/Switch';
import { IconPicker } from '@/components/IconPicker';

interface InfoWidgetsState {
  revision: string;
  items: InfoWidgetItem[];
  catalog: InfoWidgetCatalogItem[];
  categories: string[];
  prerequisites: Record<string, boolean>;
  options: {
    text_sizes: string[];
    targets: string[];
    search_providers: string[];
  };
  backup_id?: string | null;
}

export function TopWidgetsPage() {
  const { pushToast } = useToast();
  const [data, setData] = useState<InfoWidgetsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catSearch, setCatSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');

  const [drawer, setDrawer] = useState<{
    open: boolean;
    editIndex: number | null;
    type: string;
    config: Record<string, any>;
    extraYaml: string;
    secretSaved: Record<string, boolean>;
    clearSecrets: string[];
  }>({
    open: false,
    editIndex: null,
    type: 'greeting',
    config: {},
    extraYaml: '',
    secretSaved: {},
    clearSecrets: [],
  });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<InfoWidgetItem | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await apiFetch<InfoWidgetsState>('/widgets/info'));
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '加载顶部组件失败。' });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = (typeId: string) => {
    setCatalogOpen(false);
    setDrawer({
      open: true,
      editIndex: null,
      type: typeId,
      config: typeId === 'search' ? { provider: 'google' } : typeId === 'stocks' ? { provider: 'finnhub' } : {},
      extraYaml: '',
      secretSaved: {},
      clearSecrets: [],
    });
  };

  const openEdit = (item: InfoWidgetItem) => {
    setDrawer({
      open: true,
      editIndex: item.index,
      type: item.type,
      config: { ...item.config },
      extraYaml: '',
      secretSaved: { ...item.secret_saved },
      clearSecrets: [],
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSaving(true);
    try {
      const payload = {
        revision: data.revision,
        type: drawer.type,
        config: drawer.config,
        extra_yaml: drawer.extraYaml,
        clear_secrets: drawer.clearSecrets,
      };
      const next =
        drawer.editIndex !== null
          ? await apiFetch<InfoWidgetsState>(`/widgets/info/${drawer.editIndex}`, {
              method: 'PUT',
              body: payload,
            })
          : await apiFetch<InfoWidgetsState>('/widgets/info', {
              method: 'POST',
              body: payload,
            });
      setData(next);
      setDrawer((prev) => ({ ...prev, open: false }));
      pushToast({
        kind: 'success',
        message: drawer.editIndex !== null ? '顶部组件已更新。' : '已添加顶部组件。',
        undoBackupId: next.backup_id,
        onUndoSuccess: load,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存失败。' });
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    if (!data) return;
    const target = idx + dir;
    if (target < 0 || target >= data.items.length) return;
    const order = data.items.map((_, i) => i);
    const [m] = order.splice(idx, 1);
    order.splice(target, 0, m);
    try {
      const next = await apiFetch<InfoWidgetsState>('/widgets/info/reorder', {
        method: 'POST',
        body: { revision: data.revision, order },
      });
      setData(next);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '调整顺序失败。' });
    }
  };

  const handleDelete = async () => {
    if (!data || !deleteTarget) return;
    try {
      const next = await apiFetch<InfoWidgetsState>(`/widgets/info/${deleteTarget.index}`, {
        method: 'DELETE',
        body: { revision: data.revision },
      });
      setData(next);
      const title = deleteTarget.title;
      setDeleteTarget(null);
      pushToast({
        kind: 'success',
        message: `已移除顶部组件「${title}」。`,
        undoBackupId: next.backup_id,
        onUndoSuccess: load,
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除失败。' });
    }
  };

  if (loading || !data) {
    return <div className="h-48 card animate-pulse bg-surface-2" />;
  }

  const filteredCatalog = data.catalog.filter((c) => {
    if (catFilter && c.category !== catFilter) return false;
    if (!catSearch.trim()) return true;
    const q = catSearch.trim().toLowerCase();
    return (
      c.id.toLowerCase().includes(q) ||
      c.title.toLowerCase().includes(q) ||
      c.title_zh.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q)
    );
  });

  const setCfg = (key: string, val: any) =>
    setDrawer((prev) => ({ ...prev, config: { ...prev.config, [key]: val } }));

  const meta = data.catalog.find((c) => c.id === drawer.type);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">顶部信息组件</h1>
          <p className="text-xs text-muted mt-0.5">
            管理 <code>widgets.yaml</code> 中显示在 Homepage 页头的资源、搜索、时间、天气与监控组件
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCatalogOpen(true)}>
          <Plus className="w-4 h-4" />
          添加顶部组件
        </button>
      </header>

      {data.items.length === 0 ? (
        <div className="card p-12 text-center border-dashed space-y-3">
          <PanelTop className="w-8 h-8 text-muted mx-auto" />
          <h2 className="text-base font-semibold text-ink">还没有顶部组件</h2>
          <p className="text-xs text-muted">添加时间、搜索栏、系统资源或天气组件以丰富首页顶部。</p>
          <button type="button" className="btn btn-primary" onClick={() => setCatalogOpen(true)}>
            <Plus className="w-4 h-4" />
            浏览组件目录
          </button>
        </div>
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {data.items.map((item, idx) => (
            <div
              key={`${item.type}-${idx}`}
              className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/40 transition-colors"
            >
              <span className="w-9 h-9 rounded-lg bg-accent-soft text-accent grid place-items-center shrink-0 font-semibold text-xs">
                {item.type.slice(0, 2).toUpperCase()}
              </span>
              <button
                type="button"
                onClick={() => openEdit(item)}
                className="flex-1 min-w-0 text-left"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm text-ink">{item.title}</strong>
                  <code className="text-[11px] px-1.5 py-0.5 rounded bg-surface-2 text-muted">
                    {item.type}
                  </code>
                  {item.right_aligned && <span className="badge">靠右对齐</span>}
                </div>
                <p className="text-xs text-muted truncate mt-0.5">{item.summary}</p>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  className="p-1.5 rounded text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
                  aria-label="上移"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === data.items.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  className="p-1.5 rounded text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-25"
                  aria-label="下移"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="p-1.5 rounded text-muted hover:text-accent hover:bg-surface-2"
                  aria-label="编辑"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  className="p-1.5 rounded text-muted hover:text-danger hover:bg-surface-2"
                  aria-label="删除"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Catalog SlideOver */}
      <SlideOver
        open={catalogOpen}
        title="官方 Information Widgets 目录"
        subtitle={`共 ${data.catalog.length} 种页头组件，同一类型可添加多个实例`}
        onClose={() => setCatalogOpen(false)}
        widthClass="max-w-2xl"
      >
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              className="input pl-8 h-8 text-xs"
              placeholder="搜索日期、搜索、天气、Glances、Kubernetes…"
              value={catSearch}
              onChange={(e) => setCatSearch(e.target.value)}
            />
          </div>
          <select
            className="select w-36 h-8 text-xs"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="">全部分类</option>
            {data.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredCatalog.map((item) => (
            <div key={item.id} className="card p-3.5 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-ink">{item.title_zh}</strong>
                  {item.count > 0 && <span className="badge badge-accent">已添加 {item.count}</span>}
                </div>
                <code className="text-[11px] text-muted">{item.id}</code>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">{item.description}</p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-line">
                <a
                  href={item.doc}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-muted hover:text-accent inline-flex items-center gap-1"
                >
                  文档 <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => openNew(item.id)}
                >
                  <Plus className="w-3 h-3" />
                  选择添加
                </button>
              </div>
            </div>
          ))}
        </div>
      </SlideOver>

      {/* Edit / Create Info Widget Drawer */}
      <SlideOver
        open={drawer.open}
        title={
          drawer.editIndex !== null
            ? `编辑组件 · ${meta?.title_zh || drawer.type}`
            : `添加组件 · ${meta?.title_zh || drawer.type}`
        }
        subtitle={meta?.description}
        onClose={() => setDrawer((prev) => ({ ...prev, open: false }))}
        widthClass="max-w-xl"
        footer={
          <>
            {meta?.doc ? (
              <a
                href={meta.doc}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-muted hover:text-accent inline-flex items-center gap-1"
              >
                官方文档 <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDrawer((prev) => ({ ...prev, open: false }))}
              >
                取消
              </button>
              <button
                type="submit"
                form="info-widget-form"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? '保存中…' : '保存组件'}
              </button>
            </div>
          </>
        }
      >
        <form id="info-widget-form" onSubmit={handleSave} className="space-y-4">
          {drawer.type === 'greeting' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-xs font-medium text-muted">欢迎文字</span>
                <input
                  className="input"
                  value={drawer.config.text || ''}
                  onChange={(e) => setCfg('text', e.target.value)}
                  placeholder="Welcome back!"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">文字大小</span>
                <select
                  className="select"
                  value={drawer.config.text_size || ''}
                  onChange={(e) => setCfg('text_size', e.target.value)}
                >
                  <option value="">默认</option>
                  {data.options.text_sizes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">跳转链接（可选）</span>
                <input
                  className="input"
                  value={drawer.config.href || ''}
                  onChange={(e) => setCfg('href', e.target.value)}
                  placeholder="https://..."
                />
              </label>
            </div>
          )}

          {drawer.type === 'search' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">搜索引擎 Provider</span>
                <select
                  className="select"
                  value={typeof drawer.config.provider === 'string' ? drawer.config.provider : 'google'}
                  onChange={(e) => setCfg('provider', e.target.value)}
                >
                  {[...data.options.search_providers, 'custom'].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">打开方式</span>
                <select
                  className="select"
                  value={drawer.config.target || ''}
                  onChange={(e) => setCfg('target', e.target.value)}
                >
                  <option value="">默认</option>
                  {data.options.targets.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              {drawer.config.provider === 'custom' && (
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-xs font-medium text-muted">自定义搜索 URL *</span>
                  <input
                    className="input"
                    required
                    value={drawer.config.url || ''}
                    onChange={(e) => setCfg('url', e.target.value)}
                    placeholder="https://search.example.com/?q="
                  />
                </label>
              )}
              <div className="p-2.5 rounded-xl border border-line bg-surface-2/35">
                <Switch checked={Boolean(drawer.config.focus)} label="打开首页自动聚焦搜索框" onChange={(next) => setCfg('focus', next)} />
              </div>
              <div className="p-2.5 rounded-xl border border-line bg-surface-2/35">
                <Switch checked={Boolean(drawer.config.showSearchSuggestions)} label="启用搜索建议" onChange={(next) => setCfg('showSearchSuggestions', next)} />
              </div>
            </div>
          )}

          {drawer.type === 'datetime' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">文字大小</span>
                <select
                  className="select"
                  value={drawer.config.text_size || ''}
                  onChange={(e) => setCfg('text_size', e.target.value)}
                >
                  <option value="">默认</option>
                  {data.options.text_sizes.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">Locale</span>
                <input
                  className="input"
                  value={drawer.config.locale || ''}
                  onChange={(e) => setCfg('locale', e.target.value)}
                  placeholder="zh-Hans / en-GB"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">日期格式</span>
                <select
                  className="select"
                  value={drawer.config.format?.dateStyle || ''}
                  onChange={(e) =>
                    setCfg('format', { ...(drawer.config.format || {}), dateStyle: e.target.value || undefined })
                  }
                >
                  <option value="">不显示</option>
                  {['full', 'long', 'medium', 'short'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">时间格式</span>
                <select
                  className="select"
                  value={drawer.config.format?.timeStyle || ''}
                  onChange={(e) =>
                    setCfg('format', { ...(drawer.config.format || {}), timeStyle: e.target.value || undefined })
                  }
                >
                  <option value="">不显示</option>
                  {['full', 'long', 'medium', 'short'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-xs font-medium text-muted">IANA 时区</span>
                <input
                  className="input"
                  value={drawer.config.format?.timeZone || ''}
                  onChange={(e) =>
                    setCfg('format', { ...(drawer.config.format || {}), timeZone: e.target.value || undefined })
                  }
                  placeholder="Asia/Shanghai"
                />
              </label>
            </div>
          )}

          {drawer.type === 'resources' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">显示标签</span>
                  <input
                    className="input"
                    value={drawer.config.label || ''}
                    onChange={(e) => setCfg('label', e.target.value)}
                    placeholder="System"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">磁盘路径</span>
                  <input
                    className="input"
                    value={typeof drawer.config.disk === 'string' ? drawer.config.disk : ''}
                    onChange={(e) => setCfg('disk', e.target.value)}
                    placeholder="/"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['cpu', 'CPU'],
                    ['memory', '内存'],
                    ['cputemp', 'CPU 温度'],
                    ['uptime', '运行时间'],
                    ['expanded', '展开详情'],
                  ] as const
                ).map(([k, label]) => (
                  <div key={k} className="p-2.5 rounded-xl border border-line bg-surface-2/35">
                    <Switch checked={Boolean(drawer.config[k])} label={label} onChange={(next) => setCfg(k, next)} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {drawer.type === 'glances' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-xs font-medium text-muted">Glances URL *</span>
                <input
                  className="input"
                  required
                  value={drawer.config.url || ''}
                  onChange={(e) => setCfg('url', e.target.value)}
                  placeholder="http://192.0.2.20:61208"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">API 版本</span>
                <select
                  className="select"
                  value={drawer.config.version ?? ''}
                  onChange={(e) => setCfg('version', e.target.value ? Number(e.target.value) : '')}
                >
                  <option value="">默认</option>
                  <option value="3">v3</option>
                  <option value="4">v4</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">标签</span>
                <input
                  className="input"
                  value={drawer.config.label || ''}
                  onChange={(e) => setCfg('label', e.target.value)}
                  placeholder="Server"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">用户名（可选）</span>
                <input
                  className="input"
                  value={drawer.config.username || ''}
                  onChange={(e) => setCfg('username', e.target.value)}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">密码（可选）</span>
                <input
                  className="input"
                  type="password"
                  value={drawer.config.password || ''}
                  onChange={(e) => setCfg('password', e.target.value)}
                  placeholder={drawer.secretSaved.password ? '已保存；留空保持原值' : ''}
                />
              </label>
            </div>
          )}

          {(drawer.type === 'openmeteo' || drawer.type === 'openweathermap') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">显示标签</span>
                <input
                  className="input"
                  value={drawer.config.label || ''}
                  onChange={(e) => setCfg('label', e.target.value)}
                  placeholder="当前位置"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">单位</span>
                <select
                  className="select"
                  value={drawer.config.units || ''}
                  onChange={(e) => setCfg('units', e.target.value)}
                >
                  <option value="">默认</option>
                  <option value="metric">公制 (metric)</option>
                  <option value="imperial">英制 (imperial)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">纬度</span>
                <input
                  className="input"
                  type="number"
                  step="any"
                  value={drawer.config.latitude ?? ''}
                  onChange={(e) => setCfg('latitude', e.target.value ? Number(e.target.value) : '')}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">经度</span>
                <input
                  className="input"
                  type="number"
                  step="any"
                  value={drawer.config.longitude ?? ''}
                  onChange={(e) => setCfg('longitude', e.target.value ? Number(e.target.value) : '')}
                />
              </label>
              {drawer.type === 'openweathermap' && (
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-xs font-medium text-muted">API Key（可选，或在站点设置配置共享 Provider）</span>
                  <input
                    className="input"
                    type="password"
                    value={drawer.config.apiKey || ''}
                    onChange={(e) => setCfg('apiKey', e.target.value)}
                    placeholder={drawer.secretSaved.apiKey ? '已保存；留空保持原值' : ''}
                  />
                </label>
              )}
            </div>
          )}

          {drawer.type === 'logo' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-muted">自定义 Logo 图标（留空使用 Homepage 默认 Logo）</span>
                <IconPicker value={drawer.config.icon || ''} onChange={(v) => setCfg('icon', v)} fallbackName="HP" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">点击链接（可选）</span>
                  <input className="input" value={drawer.config.href || ''} onChange={(e) => setCfg('href', e.target.value)} placeholder="https://..." />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">打开方式</span>
                  <select className="select" value={drawer.config.target || ''} onChange={(e) => setCfg('target', e.target.value)}>
                    <option value="">默认</option>
                    {data.options.targets.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>
              </div>
            </div>
          )}

          {drawer.type === 'stocks' && (
            <div className="space-y-3">
              {!data.prerequisites?.finnhub && (
                <div className="text-xs px-3 py-2 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                  请先在「站点与安全 → 共享 Providers」中配置 Finnhub API Key。
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-muted">缓存（分钟）</span>
                  <input className="input" type="number" min={1} value={drawer.config.cache ?? ''} onChange={(e) => setCfg('cache', e.target.value ? Number(e.target.value) : '')} placeholder="1" />
                </label>
                <div className="p-2.5 rounded-xl border border-line bg-surface-2/35 self-end">
                  <Switch checked={Boolean(drawer.config.color)} label="涨跌颜色" onChange={(next) => setCfg('color', next)} />
                </div>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">股票代码列表（每行一个，最多 8 个）</span>
                <textarea
                  className="textarea font-mono text-xs"
                  rows={5}
                  value={Array.isArray(drawer.config.watchlist) ? drawer.config.watchlist.join('\n') : ''}
                  onChange={(e) =>
                    setCfg(
                      'watchlist',
                      e.target.value
                        .split('\n')
                        .map((s) => s.trim())
                        .filter(Boolean)
                    )
                  }
                  placeholder={'AAPL\nMSFT\nNVDA'}
                />
              </label>
            </div>
          )}

          {drawer.type === 'customapi' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="sm:col-span-2 block space-y-1">
                <span className="text-xs font-medium text-muted">API 地址 *</span>
                <input className="input" required value={drawer.config.url || ''} onChange={(e) => setCfg('url', e.target.value)} placeholder="https://api.example.com/status" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">显示标签</span>
                <input className="input" value={drawer.config.label || ''} onChange={(e) => setCfg('label', e.target.value)} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">HTTP 方法</span>
                <select className="select" value={drawer.config.method || 'GET'} onChange={(e) => setCfg('method', e.target.value)}>
                  {['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">刷新间隔（ms）</span>
                <input className="input" type="number" min={1000} value={drawer.config.refreshInterval ?? ''} onChange={(e) => setCfg('refreshInterval', e.target.value ? Number(e.target.value) : '')} placeholder="10000" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted">点击链接</span>
                <input className="input" value={drawer.config.href || ''} onChange={(e) => setCfg('href', e.target.value)} />
              </label>
            </div>
          )}

          {/* Universal extra YAML block for all other widgets or advanced fields */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">
              {['greeting', 'search', 'datetime', 'resources', 'glances', 'openmeteo', 'openweathermap', 'logo', 'stocks', 'customapi'].includes(
                drawer.type
              )
                ? '额外 YAML 配置（可选，如 mappings / headers）'
                : '组件配置（YAML 映射）'}
            </span>
            <textarea
              className="textarea font-mono text-xs"
              rows={8}
              value={drawer.extraYaml}
              onChange={(e) => setDrawer((prev) => ({ ...prev, extraYaml: e.target.value }))}
              placeholder="输入其他官方字段，如：&#10;cache: 5&#10;refresh: 5000"
              spellCheck={false}
            />
          </label>
        </form>
      </SlideOver>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`移除顶部组件「${deleteTarget?.title || ''}」？`}
        description="将从 widgets.yaml 中移除该组件（删除后可一键撤销）。"
        confirmLabel="移除"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
