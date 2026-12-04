import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Blocks,
  CheckCircle2,
  Eye,
  KeyRound,
  Play,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type {
  ServiceItem,
  ServiceWidgetConfig,
  ServiceWidgetSchema,
  StudioGroup,
  StudioState,
} from '@/types';
import { SlideOver } from '@/components/SlideOver';
import { IconPicker } from '@/components/IconPicker';
import { DiffModal } from '@/components/DiffModal';
import { Switch } from '@/components/Switch';

export interface ServicePrefill {
  name?: string;
  href?: string;
  icon?: string;
  description?: string;
  server?: string;
  container?: string;
  widgetType?: string;
  groupIndex?: number;
}

interface ServiceDrawerProps {
  open: boolean;
  studio: StudioState;
  groupIndex: number;
  editingItem: ServiceItem | null;
  prefill?: ServicePrefill | null;
  catalog: Record<string, ServiceWidgetSchema>;
  onSaved: (next: StudioState) => void;
  onClose: () => void;
}

interface TestState {
  loading: boolean;
  ok?: boolean;
  message?: string;
  metrics?: { label: string; value: any }[];
}

export function ServiceDrawer({
  open,
  studio,
  groupIndex,
  editingItem,
  prefill,
  catalog,
  onSaved,
  onClose,
}: ServiceDrawerProps) {
  const { pushToast } = useToast();
  const serviceGroups = studio.groups.filter((g) => g.kind === 'services') as StudioGroup[];

  const [targetGroup, setTargetGroup] = useState(groupIndex);
  const [name, setName] = useState('');
  const [href, setHref] = useState('');
  const [icon, setIcon] = useState('');
  const [description, setDescription] = useState('');
  const [target, setTarget] = useState('');
  const [siteMonitor, setSiteMonitor] = useState('');
  const [ping, setPing] = useState('');
  const [server, setServer] = useState('');
  const [container, setContainer] = useState('');
  const [proxmoxNode, setProxmoxNode] = useState('');
  const [proxmoxVMID, setProxmoxVMID] = useState('');
  const [proxmoxType, setProxmoxType] = useState('qemu');
  const [widgets, setWidgets] = useState<ServiceWidgetConfig[]>([]);
  const [extra, setExtra] = useState('');

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [testResults, setTestResults] = useState<Record<number, TestState>>({});
  const [saving, setSaving] = useState(false);
  const [dockerContainers, setDockerContainers] = useState<{ name: string; state: string }[]>([]);
  const [loadingDocker, setLoadingDocker] = useState(false);
  const [proxmoxResources, setProxmoxResources] = useState<
    { vmid: number; name: string; type: string; node: string; status: string }[]
  >([]);
  const [loadingProxmox, setLoadingProxmox] = useState(false);
  const [diffModal, setDiffModal] = useState<{ open: boolean; diff: string; changed: boolean }>({
    open: false,
    diff: '',
    changed: false,
  });

  // Live cascading Docker containers loader
  useEffect(() => {
    if (!open || !server.trim() || !studio.docker_servers.includes(server.trim())) {
      setDockerContainers([]);
      return;
    }
    const controller = new AbortController();
    setLoadingDocker(true);
    apiFetch<any>(`/docker/containers?server=${encodeURIComponent(server.trim())}`, {
      signal: controller.signal,
    })
      .then((res) => {
        setDockerContainers(
          (res.containers || []).map((c: any) => ({ name: String(c.name), state: String(c.state) }))
        );
      })
      .catch(() => setDockerContainers([]))
      .finally(() => setLoadingDocker(false));
    return () => controller.abort();
  }, [open, server, studio.docker_servers]);

  // Live cascading Proxmox VM/LXC loader
  useEffect(() => {
    if (!open || !proxmoxNode.trim() || !studio.proxmox_nodes.includes(proxmoxNode.trim())) {
      setProxmoxResources([]);
      return;
    }
    const controller = new AbortController();
    setLoadingProxmox(true);
    apiFetch<any>(`/proxmox/resources?node=${encodeURIComponent(proxmoxNode.trim())}`, {
      signal: controller.signal,
    })
      .then((res) => {
        setProxmoxResources(
          (res.resources || []).map((r: any) => ({
            vmid: Number(r.vmid),
            name: String(r.name),
            type: String(r.type || 'qemu'),
            node: String(r.node),
            status: String(r.status),
          }))
        );
      })
      .catch(() => setProxmoxResources([]))
      .finally(() => setLoadingProxmox(false));
    return () => controller.abort();
  }, [open, proxmoxNode, studio.proxmox_nodes]);

  useEffect(() => {
    if (!open) return;
    setTestResults({});
    setPickerOpen(false);
    setPickerQuery('');
    if (editingItem) {
      setTargetGroup(groupIndex);
      setName(editingItem.name);
      setHref(editingItem.href);
      setIcon(editingItem.icon);
      setDescription(editingItem.description);
      setTarget(editingItem.target);
      setSiteMonitor(editingItem.siteMonitor);
      setPing(editingItem.ping);
      setServer(editingItem.server);
      setContainer(editingItem.container);
      setProxmoxNode(editingItem.proxmoxNode);
      setProxmoxVMID(editingItem.proxmoxVMID);
      setProxmoxType(editingItem.proxmoxType || 'qemu');
      setWidgets(
        (editingItem.widgets || []).map((w) => ({
          ...w,
          fields: { ...w.fields },
          secret_saved: { ...w.secret_saved },
          selected_fields: [...(w.selected_fields || [])],
          clear_secrets: [],
        }))
      );
      setExtra(editingItem.extra || '');
    } else {
      setTargetGroup(prefill?.groupIndex ?? groupIndex);
      setName(prefill?.name || '');
      setHref(prefill?.href || '');
      setIcon(prefill?.icon || '');
      setDescription(prefill?.description || '');
      setTarget('');
      setSiteMonitor('');
      setPing('');
      setServer(prefill?.server || '');
      setContainer(prefill?.container || '');
      setProxmoxNode('');
      setProxmoxVMID('');
      setProxmoxType('qemu');
      setWidgets(
        prefill?.widgetType
          ? [
              {
                type: prefill.widgetType,
                original_index: -1,
                fields: prefill.href ? { url: prefill.href } : {},
                secret_saved: {},
                selected_fields: [],
                clear_secrets: [],
                extra: '',
              },
            ]
          : []
      );
      setExtra('');
    }
  }, [open, groupIndex, editingItem, prefill]);

  const catalogEntries = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return Object.entries(catalog)
      .filter(([id, schema]) => {
        if (!q) return true;
        return (
          id.toLowerCase().includes(q) ||
          schema.label.toLowerCase().includes(q) ||
          schema.category.toLowerCase().includes(q) ||
          schema.description.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [catalog, pickerQuery]);

  const addWidget = (typeId: string) => {
    setWidgets((prev) => [
      ...prev,
      {
        type: typeId,
        original_index: -1,
        fields: href ? { url: href } : {},
        secret_saved: {},
        selected_fields: [],
        clear_secrets: [],
        extra: '',
      },
    ]);
    setPickerOpen(false);
    setPickerQuery('');
  };

  const updateWidget = (idx: number, patch: Partial<ServiceWidgetConfig>) => {
    setWidgets((prev) => prev.map((w, i) => (i === idx ? { ...w, ...patch } : w)));
  };

  const moveWidget = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= widgets.length) return;
    setWidgets((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const testWidgetAt = async (idx: number) => {
    const w = widgets[idx];
    if (!w?.type) return;
    setTestResults((prev) => ({ ...prev, [idx]: { loading: true } }));
    try {
      const res = await apiFetch<any>('/widgets/test', {
        method: 'POST',
        body: {
          type: w.type,
          config: w.fields,
          extra: w.extra,
          group_index: editingItem ? groupIndex : null,
          item_index: editingItem ? editingItem.index : null,
          original_index: w.original_index,
        },
      });
      setTestResults((prev) => ({
        ...prev,
        [idx]: { loading: false, ok: true, message: res.message, metrics: res.metrics },
      }));
    } catch (err: any) {
      setTestResults((prev) => ({
        ...prev,
        [idx]: { loading: false, ok: false, message: err?.message || '连接测试失败' },
      }));
    }
  };

  const buildBody = (dryRun: boolean) => ({
    revision: studio.revision,
    group_index: targetGroup,
    name: name.trim(),
    href: href.trim(),
    icon: icon.trim(),
    description: description.trim(),
    target,
    siteMonitor: siteMonitor.trim(),
    ping: ping.trim(),
    server: server.trim(),
    container: container.trim(),
    proxmoxNode: proxmoxNode.trim(),
    proxmoxVMID: proxmoxVMID.trim(),
    proxmoxType: proxmoxNode.trim() ? proxmoxType : '',
    widgets: widgets.map((w) => ({
      type: w.type,
      original_index: w.original_index,
      fields: w.fields,
      selected_fields: w.selected_fields,
      clear_secrets: w.clear_secrets || [],
      extra: w.extra,
    })),
    extra,
    dry_run: dryRun,
  });

  const submit = async (dryRun: boolean) => {
    setSaving(true);
    try {
      const url = editingItem
        ? `/studio/services/${groupIndex}/${editingItem.index}`
        : '/studio/services';
      const method = editingItem ? 'PUT' : 'POST';
      const res = await apiFetch<any>(url, { method, body: buildBody(dryRun) });
      if (dryRun) {
        setDiffModal({ open: true, diff: res.diff, changed: res.changed });
      } else {
        setDiffModal({ open: false, diff: '', changed: false });
        onSaved(res as StudioState);
        pushToast({
          kind: 'success',
          message: editingItem ? `服务「${name.trim()}」已更新。` : `已添加服务「${name.trim()}」。`,
          undoBackupId: res.backup_id,
          onUndoSuccess: async () => onSaved(await apiFetch<StudioState>('/studio')),
        });
        onClose();
      }
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存服务失败。' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SlideOver
        open={open}
        title={editingItem ? `编辑服务 · ${editingItem.name}` : '新增服务'}
        subtitle="所见即所得修改服务卡片、多 Widget 与运行状态集成"
        onClose={onClose}
        widthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving || !name.trim()}
              onClick={() => submit(true)}
            >
              <Eye className="w-3.5 h-3.5" />
              预览 Diff
            </button>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                取消
              </button>
              <button
                type="submit"
                form="studio-service-form"
                className="btn btn-primary"
                disabled={saving || !name.trim()}
              >
                {saving ? '保存中…' : '保存服务'}
              </button>
            </div>
          </>
        }
      >
        <form
          id="studio-service-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
          className="space-y-5"
        >
          {/* Basic section */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-subtle">基本信息</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">服务名称 *</span>
                <input
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jellyfin / Proxmox / NAS"
                  autoFocus
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">所属分组</span>
                <select
                  className="select"
                  value={targetGroup}
                  onChange={(e) => setTargetGroup(Number(e.target.value))}
                >
                  {serviceGroups.map((g) => (
                    <option key={g.id} value={g.index}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">访问地址</span>
              <input
                className="input"
                value={href}
                onChange={(e) => setHref(e.target.value)}
                placeholder="https://service.example.com"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted">图标</span>
              <IconPicker value={icon} onChange={setIcon} fallbackName={name || 'S'} />
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">简短说明</span>
              <input
                className="input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="卡片副标题说明"
              />
            </label>
          </section>

          {/* Service Widgets */}
          <section className="space-y-3 pt-2 border-t border-line">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-subtle">
                  服务卡片组件（Service Widgets）
                </h3>
                <p className="text-[11px] text-muted mt-0.5">
                  支持多 Widget、动态表单、连接测试与可选密钥清除
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setPickerOpen((prev) => !prev)}
              >
                <Plus className="w-3.5 h-3.5" />
                添加组件
              </button>
            </div>

            {pickerOpen && (
              <div className="card p-3 space-y-2.5 border-accent/40 bg-surface-2/30">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    className="input pl-8 h-8 text-xs"
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="搜索 160+ 官方 Service Widget（如 jellyfin、portainer、proxmox、sonarr…）"
                    autoFocus
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {catalogEntries.map(([id, schema]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => addWidget(id)}
                      className="p-2 rounded-lg border border-line bg-surface hover:border-accent text-left transition-colors"
                    >
                      <div className="text-xs font-medium text-ink truncate">{schema.label}</div>
                      <div className="text-[10px] text-muted truncate">
                        {id} · {schema.category}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {widgets.length === 0 ? (
              <div className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-muted">
                尚未附加 Service Widget，点击右上角「添加组件」按官方模板配置实时指标。
              </div>
            ) : (
              <div className="space-y-3">
                {widgets.map((w, idx) => {
                  const schema = catalog[w.type];
                  const testState = testResults[idx];
                  // Variant-aware allowed_fields (supports field_variants like fileflows / beszel)
                  let allowedFields = schema?.default_allowed_fields || schema?.allowed_fields || [];
                  if (schema?.field_variants && typeof schema.field_variants === 'object') {
                    for (const [variantKey, variantMap] of Object.entries(schema.field_variants)) {
                      const chosen = String(w.fields?.[variantKey] ?? '').trim();
                      if (chosen && variantMap && typeof variantMap === 'object' && Array.isArray((variantMap as any)[chosen])) {
                        allowedFields = (variantMap as any)[chosen];
                        break;
                      }
                    }
                  }
                  const clearSet = new Set(w.clear_secrets || []);

                  return (
                    <div key={`${w.type}-${idx}`} className="card p-3.5 space-y-3 bg-surface-2/30">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Blocks className="w-4 h-4 text-accent shrink-0" />
                          <strong className="text-sm text-ink truncate">
                            {schema?.label || w.type}
                          </strong>
                          <code className="text-[11px] px-1.5 py-0.5 rounded bg-surface-2 text-muted">
                            {w.type}
                          </code>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            disabled={testState?.loading}
                            onClick={() => testWidgetAt(idx)}
                          >
                            <Play className="w-3 h-3" />
                            {testState?.loading ? '测试中…' : '测试连接'}
                          </button>
                          <button
                            type="button"
                            className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-30"
                            disabled={idx === 0}
                            onClick={() => moveWidget(idx, -1)}
                            aria-label="上移组件"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-30"
                            disabled={idx === widgets.length - 1}
                            onClick={() => moveWidget(idx, 1)}
                            aria-label="下移组件"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            className="p-1 rounded text-muted hover:text-danger hover:bg-surface-2"
                            onClick={() => setWidgets((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="移除组件"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {schema?.notice && (
                        <div className="text-xs px-2.5 py-1.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                          {schema.notice}
                        </div>
                      )}

                      {testState && !testState.loading && (
                        <div
                          className={`text-xs px-3 py-2 rounded-lg border flex flex-col gap-1.5 ${
                            testState.ok
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                              : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-medium">
                            {testState.ok ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{testState.message}</span>
                          </div>
                          {testState.metrics && testState.metrics.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {testState.metrics.map((m, mi) => (
                                <span key={mi} className="badge">
                                  {m.label}: <b>{String(m.value)}</b>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {schema?.fields && schema.fields.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {schema.fields.map((field) => {
                            const val = w.fields[field.name];
                            const isSecret = field.kind === 'secret';
                            const savedSecret = Boolean(w.secret_saved?.[field.name]);
                            const markedClear = clearSet.has(field.name);

                            if (field.kind === 'bool') {
                              return (
                                <div
                                  key={field.name}
                                  className="px-3 py-2 rounded-lg border border-line bg-surface self-start"
                                >
                                  <Switch
                                    checked={Boolean(val)}
                                    label={field.label}
                                    onChange={(next) =>
                                      updateWidget(idx, {
                                        fields: { ...w.fields, [field.name]: next },
                                      })
                                    }
                                  />
                                </div>
                              );
                            }

                            return (
                              <label
                                key={field.name}
                                className={`block space-y-1 ${field.kind === 'yaml' ? 'sm:col-span-2' : ''}`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-medium text-muted">
                                    {field.label}
                                    {field.required && <span className="text-danger ml-0.5">*</span>}
                                  </span>
                                  {isSecret && savedSecret && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextClear = new Set(w.clear_secrets || []);
                                        if (nextClear.has(field.name)) nextClear.delete(field.name);
                                        else nextClear.add(field.name);
                                        updateWidget(idx, { clear_secrets: Array.from(nextClear) });
                                      }}
                                      className={`text-[11px] flex items-center gap-0.5 ${
                                        markedClear ? 'text-danger font-medium' : 'text-accent hover:underline'
                                      }`}
                                    >
                                      <KeyRound className="w-3 h-3" />
                                      {markedClear ? '将清除密钥（撤销）' : '已保存 · 清除'}
                                    </button>
                                  )}
                                </div>

                                {field.kind === 'select' && field.options ? (
                                  <select
                                    className="select h-8 text-xs"
                                    value={val ?? ''}
                                    onChange={(e) =>
                                      updateWidget(idx, {
                                        fields: { ...w.fields, [field.name]: e.target.value },
                                      })
                                    }
                                  >
                                    <option value="">默认</option>
                                    {field.options.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                ) : field.kind === 'yaml' ? (
                                  <textarea
                                    className="textarea font-mono text-xs"
                                    rows={3}
                                    value={val ?? ''}
                                    onChange={(e) =>
                                      updateWidget(idx, {
                                        fields: { ...w.fields, [field.name]: e.target.value },
                                      })
                                    }
                                    placeholder={field.placeholder}
                                    spellCheck={false}
                                  />
                                ) : (
                                  <input
                                    className="input h-8 text-xs"
                                    type={
                                      isSecret
                                        ? 'password'
                                        : field.kind === 'number'
                                          ? 'number'
                                          : 'text'
                                    }
                                    disabled={markedClear}
                                    value={val ?? ''}
                                    onChange={(e) =>
                                      updateWidget(idx, {
                                        fields: { ...w.fields, [field.name]: e.target.value },
                                      })
                                    }
                                    placeholder={
                                      isSecret && savedSecret
                                        ? markedClear
                                          ? '保存时将清除此密钥'
                                          : '已保存；留空保持原值'
                                        : field.placeholder || ''
                                    }
                                    autoComplete={isSecret ? 'new-password' : 'off'}
                                  />
                                )}
                                {field.help && (
                                  <span className="block text-[11px] text-subtle">{field.help}</span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      )}

                      {allowedFields.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-xs font-medium text-muted">
                            显示指标字段（最多建议选 4 项，当前 {w.selected_fields.length} 项）
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {allowedFields.map((af) => {
                              const active = w.selected_fields.includes(af);
                              return (
                                <button
                                  key={af}
                                  type="button"
                                  onClick={() => {
                                    const next = active
                                      ? w.selected_fields.filter((x) => x !== af)
                                      : [...w.selected_fields, af];
                                    updateWidget(idx, { selected_fields: next });
                                  }}
                                  className={`px-2 py-0.5 rounded-md text-xs border transition-colors ${
                                    active
                                      ? 'bg-accent-soft text-accent border-accent/40 font-medium'
                                      : 'bg-surface text-muted border-line hover:text-ink'
                                  }`}
                                >
                                  {af}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <details className="text-xs">
                        <summary className="text-muted cursor-pointer select-none">
                          其他组件 YAML 字段
                        </summary>
                        <textarea
                          className="textarea font-mono text-xs mt-1.5"
                          rows={3}
                          value={w.extra}
                          onChange={(e) => updateWidget(idx, { extra: e.target.value })}
                          spellCheck={false}
                        />
                      </details>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Monitoring & Target */}
          <section className="space-y-3 pt-2 border-t border-line">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-subtle flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              监控与运行状态集成
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">打开方式</span>
                <select
                  className="select"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  <option value="">跟随全局</option>
                  <option value="_blank">新标签 (_blank)</option>
                  <option value="_self">当前页 (_self)</option>
                  <option value="_top">顶层窗口 (_top)</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">Site Monitor URL</span>
                <input
                  className="input"
                  value={siteMonitor}
                  onChange={(e) => setSiteMonitor(e.target.value)}
                  placeholder="http://10.0.0.10:8096"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">ICMP Ping 主机</span>
                <input
                  className="input"
                  value={ping}
                  onChange={(e) => setPing(e.target.value)}
                  placeholder="192.0.2.10"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">Docker 主机 (server)</span>
                {studio.docker_servers.length > 0 ? (
                  <select
                    className="select"
                    value={server}
                    onChange={(e) => {
                      setServer(e.target.value);
                      if (!e.target.value) setContainer('');
                    }}
                  >
                    <option value="">不绑定 Docker</option>
                    {studio.docker_servers.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                    {server && !studio.docker_servers.includes(server) && (
                      <option value={server}>{server}（自定义）</option>
                    )}
                  </select>
                ) : (
                  <input
                    className="input"
                    value={server}
                    onChange={(e) => setServer(e.target.value)}
                    placeholder="先在 Docker 页面添加主机，或手填 server 名"
                  />
                )}
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">
                  Docker 容器名 {loadingDocker && <span className="text-accent">（读取中…）</span>}
                </span>
                {dockerContainers.length > 0 ? (
                  <select
                    className="select"
                    value={container}
                    onChange={(e) => setContainer(e.target.value)}
                  >
                    <option value="">选择容器…</option>
                    {dockerContainers.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.state})
                      </option>
                    ))}
                    {container && !dockerContainers.some((c) => c.name === container) && (
                      <option value={container}>{container}（当前配置）</option>
                    )}
                  </select>
                ) : (
                  <input
                    className="input"
                    value={container}
                    onChange={(e) => setContainer(e.target.value)}
                    placeholder={server ? '输入容器名' : '请先选择 Docker 主机'}
                  />
                )}
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">Proxmox 节点</span>
                {studio.proxmox_nodes.length > 0 ? (
                  <select
                    className="select"
                    value={proxmoxNode}
                    onChange={(e) => {
                      setProxmoxNode(e.target.value);
                      if (!e.target.value) setProxmoxVMID('');
                    }}
                  >
                    <option value="">不绑定 PVE</option>
                    {studio.proxmox_nodes.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                    {proxmoxNode && !studio.proxmox_nodes.includes(proxmoxNode) && (
                      <option value={proxmoxNode}>{proxmoxNode}（自定义）</option>
                    )}
                  </select>
                ) : (
                  <input
                    className="input"
                    value={proxmoxNode}
                    onChange={(e) => setProxmoxNode(e.target.value)}
                    placeholder="留空不绑定 PVE"
                  />
                )}
              </label>
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="text-xs font-medium text-muted">
                  VM / LXC {loadingProxmox && <span className="text-accent">（读取中…）</span>}
                </span>
                {proxmoxResources.length > 0 ? (
                  <select
                    className="select"
                    value={proxmoxVMID ? `${proxmoxType}:${proxmoxVMID}` : ''}
                    onChange={(e) => {
                      if (!e.target.value) {
                        setProxmoxVMID('');
                        return;
                      }
                      const [t, id] = e.target.value.split(':');
                      setProxmoxType(t || 'qemu');
                      setProxmoxVMID(id || '');
                    }}
                  >
                    <option value="">选择 VM / LXC…</option>
                    {proxmoxResources.map((r) => (
                      <option key={`${r.type}:${r.vmid}`} value={`${r.type}:${r.vmid}`}>
                        [{r.type.toUpperCase()} {r.vmid}] {r.name} ({r.status})
                      </option>
                    ))}
                    {proxmoxVMID &&
                      !proxmoxResources.some(
                        (r) => String(r.vmid) === proxmoxVMID && r.type === (proxmoxType || 'qemu')
                      ) && (
                        <option value={`${proxmoxType || 'qemu'}:${proxmoxVMID}`}>
                          {(proxmoxType || 'qemu').toUpperCase()} {proxmoxVMID}（当前配置）
                        </option>
                      )}
                  </select>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      className="input"
                      value={proxmoxVMID}
                      onChange={(e) => setProxmoxVMID(e.target.value)}
                      placeholder="VMID (如 101)"
                    />
                    <select
                      className="select"
                      value={proxmoxType}
                      onChange={(e) => setProxmoxType(e.target.value)}
                    >
                      <option value="qemu">QEMU (VM)</option>
                      <option value="lxc">LXC</option>
                    </select>
                  </div>
                )}
              </label>
            </div>

            {server && container && proxmoxNode && proxmoxVMID && (
              <div className="text-xs px-3 py-2 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                提示：当前同时配置了 Docker 与 Proxmox 运行状态集成，Homepage 卡片将同时渲染两套状态。
              </div>
            )}
          </section>

          <details className="card p-3">
            <summary className="text-xs font-medium text-muted cursor-pointer select-none">
              额外服务 YAML 字段
            </summary>
            <textarea
              className="textarea font-mono text-xs mt-2.5"
              rows={5}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              spellCheck={false}
            />
          </details>
        </form>
      </SlideOver>

      <DiffModal
        open={diffModal.open}
        title="services.yaml 保存前变更预览"
        diff={diffModal.diff}
        changed={diffModal.changed}
        loading={saving}
        onConfirm={() => submit(false)}
        onClose={() => setDiffModal((prev) => ({ ...prev, open: false }))}
      />
    </>
  );
}
