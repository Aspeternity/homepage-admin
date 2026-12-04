import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Blocks,
  Box,
  CheckCircle2,
  Code2,
  Eye,
  KeyRound,
  Play,
  Plus,
  Sliders,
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
import {
  Badge,
  Button,
  Callout,
  cn,
  DiffModal,
  EmptyState,
  Field,
  IconButton,
  IconPicker,
  Input,
  LoadingBlock,
  SearchInput,
  SectionTitle,
  Select,
  Sheet,
  Switch,
  Tabs,
  Textarea,
} from '@/ui';
const LazyCodeEditor = lazy(() =>
  import('@/ui/code-editor').then((m) => ({ default: m.CodeEditor }))
);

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

export interface ServiceEditorProps {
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

type EditorTab = 'basic' | 'monitor' | 'integrations' | 'widgets' | 'advanced';

export function ServiceEditor({
  open,
  studio,
  groupIndex,
  editingItem,
  prefill,
  catalog,
  onSaved,
  onClose,
}: ServiceEditorProps) {
  const { pushToast } = useToast();
  const serviceGroups = studio.groups.filter((g) => g.kind === 'services') as StudioGroup[];

  const [activeTab, setActiveTab] = useState<EditorTab>('basic');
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
    setActiveTab(prefill?.widgetType && !editingItem ? 'widgets' : 'basic');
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
    if (!name.trim()) {
      setActiveTab('basic');
      pushToast({ kind: 'error', message: '请先填写服务名称。' });
      return;
    }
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

  const monitorCount = (siteMonitor.trim() ? 1 : 0) + (ping.trim() ? 1 : 0);
  const integrationCount = (server.trim() && container.trim() ? 1 : 0) + (proxmoxNode.trim() && proxmoxVMID.trim() ? 1 : 0);

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        width="lg"
        flush
        eyebrow="services.yaml"
        title={editingItem ? `编辑服务 · ${editingItem.name}` : '新增服务'}
        description="所见即所得修改服务卡片、多 Widget 与运行状态集成"
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              icon={Eye}
              disabled={saving || !name.trim()}
              onClick={() => submit(true)}
            >
              预览变更
            </Button>
            <div className="flex items-center gap-2 ml-auto">
              <Button variant="ghost" onClick={onClose} disabled={saving}>
                取消
              </Button>
              <Button
                type="submit"
                form="studio-service-form"
                variant="primary"
                loading={saving}
                disabled={!name.trim()}
              >
                保存服务
              </Button>
            </div>
          </div>
        }
      >
        <div className="sticky top-0 z-10 bg-raised px-6 pt-3 pb-2 border-b border-line/80">
          <Tabs<EditorTab>
            value={activeTab}
            onChange={setActiveTab}
            items={[
              { value: 'basic', label: '基础', icon: Sliders },
              { value: 'monitor', label: '监控', icon: Activity, count: monitorCount || undefined },
              { value: 'integrations', label: '集成', icon: Box, count: integrationCount || undefined },
              { value: 'widgets', label: 'Widget', icon: Blocks, count: widgets.length || undefined },
              { value: 'advanced', label: '高级', icon: Code2 },
            ]}
          />
        </div>

        <form
          id="studio-service-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
          className="px-5 py-5 space-y-5"
        >
          {/* Basic Tab */}
          {activeTab === 'basic' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label="服务名称" required htmlFor="svc-name">
                  <Input
                    id="svc-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jellyfin / Proxmox / NAS"
                    autoFocus
                  />
                </Field>
                <Field label="所属分组" htmlFor="svc-group">
                  <Select
                    id="svc-group"
                    value={String(targetGroup)}
                    onChange={(e) => setTargetGroup(Number(e.target.value))}
                    options={serviceGroups.map((g) => ({ value: String(g.index), label: g.name }))}
                  />
                </Field>
              </div>

              <Field label="访问地址" htmlFor="svc-href">
                <Input
                  id="svc-href"
                  mono
                  value={href}
                  onChange={(e) => setHref(e.target.value)}
                  placeholder="https://service.example.com"
                />
              </Field>

              <Field label="图标">
                <IconPicker value={icon} onChange={setIcon} fallbackName={name || 'S'} />
              </Field>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <Field label="简短说明" htmlFor="svc-desc" className="sm:col-span-2">
                  <Input
                    id="svc-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="卡片副标题说明"
                  />
                </Field>
                <Field label="打开方式" htmlFor="svc-target">
                  <Select
                    id="svc-target"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    options={[
                      { value: '', label: '跟随全局' },
                      { value: '_blank', label: '新标签 (_blank)' },
                      { value: '_self', label: '当前页 (_self)' },
                      { value: '_top', label: '顶层窗口 (_top)' },
                    ]}
                  />
                </Field>
              </div>
            </div>
          )}

          {/* Monitor Tab */}
          {activeTab === 'monitor' && (
            <div className="space-y-4">
              <Callout tone="info">
                配置 HTTP 状态检测或 ICMP Ping 后，Homepage 卡片右上角会显示实时在线状态圆点与延迟。
              </Callout>
              <Field
                label="Site Monitor URL"
                htmlFor="svc-sitemonitor"
                hint="通过 HTTP HEAD/GET 检测站点响应状态码，留空则不启用"
              >
                <Input
                  id="svc-sitemonitor"
                  mono
                  value={siteMonitor}
                  onChange={(e) => setSiteMonitor(e.target.value)}
                  placeholder="http://10.0.0.10:8096"
                />
              </Field>
              <Field
                label="ICMP Ping 主机"
                htmlFor="svc-ping"
                hint="填写 IP 或主机名，检测网络延迟（需要 Homepage 容器具备 ping 权限）"
              >
                <Input
                  id="svc-ping"
                  mono
                  value={ping}
                  onChange={(e) => setPing(e.target.value)}
                  placeholder="192.0.2.10"
                />
              </Field>
            </div>
          )}

          {/* Integrations Tab */}
          {activeTab === 'integrations' && (
            <div className="space-y-5">
              <div className="space-y-3">
                <SectionTitle>Docker 容器集成</SectionTitle>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Docker 主机 (server)" htmlFor="svc-docker-server">
                    {studio.docker_servers.length > 0 ? (
                      <Select
                        id="svc-docker-server"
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
                      </Select>
                    ) : (
                      <Input
                        id="svc-docker-server"
                        mono
                        value={server}
                        onChange={(e) => setServer(e.target.value)}
                        placeholder="先在 Docker 页面添加主机，或手填 server 名"
                      />
                    )}
                  </Field>

                  <Field
                    label="Docker 容器名"
                    aside={loadingDocker ? <span className="text-accent">读取中…</span> : undefined}
                    htmlFor="svc-docker-container"
                  >
                    {dockerContainers.length > 0 ? (
                      <Select
                        id="svc-docker-container"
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
                      </Select>
                    ) : (
                      <Input
                        id="svc-docker-container"
                        mono
                        value={container}
                        onChange={(e) => setContainer(e.target.value)}
                        placeholder={server ? '输入容器名' : '请先选择 Docker 主机'}
                      />
                    )}
                  </Field>
                </div>
              </div>

              <div className="pt-4 border-t border-line space-y-3">
                <SectionTitle>Proxmox VE 资源集成</SectionTitle>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Field label="Proxmox 节点" htmlFor="svc-pve-node">
                    {studio.proxmox_nodes.length > 0 ? (
                      <Select
                        id="svc-pve-node"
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
                      </Select>
                    ) : (
                      <Input
                        id="svc-pve-node"
                        mono
                        value={proxmoxNode}
                        onChange={(e) => setProxmoxNode(e.target.value)}
                        placeholder="留空不绑定 PVE"
                      />
                    )}
                  </Field>

                  <Field
                    label="VM / LXC"
                    aside={loadingProxmox ? <span className="text-accent">读取中…</span> : undefined}
                    className="sm:col-span-2"
                    htmlFor="svc-pve-vmid"
                  >
                    {proxmoxResources.length > 0 ? (
                      <Select
                        id="svc-pve-vmid"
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
                      </Select>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          id="svc-pve-vmid"
                          mono
                          value={proxmoxVMID}
                          onChange={(e) => setProxmoxVMID(e.target.value)}
                          placeholder="VMID (如 101)"
                        />
                        <Select
                          value={proxmoxType}
                          onChange={(e) => setProxmoxType(e.target.value)}
                          options={[
                            { value: 'qemu', label: 'QEMU (VM)' },
                            { value: 'lxc', label: 'LXC' },
                          ]}
                        />
                      </div>
                    )}
                  </Field>
                </div>
              </div>

              {server && container && proxmoxNode && proxmoxVMID && (
                <Callout tone="warn">
                  当前同时配置了 Docker 与 Proxmox 运行状态集成，Homepage 卡片将同时渲染两套状态。
                </Callout>
              )}
            </div>
          )}

          {/* Widgets Tab */}
          {activeTab === 'widgets' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[13.5px] font-semibold text-fg">服务卡片组件（Service Widgets）</div>
                  <div className="text-[12px] text-dim">支持多 Widget、动态表单、连接测试与可选密钥清除</div>
                </div>
                <Button size="sm" variant="primary" icon={Plus} onClick={() => setPickerOpen((prev) => !prev)}>
                  {pickerOpen ? '收起目录' : '添加组件'}
                </Button>
              </div>

              {pickerOpen && (
                <div className="rounded-md border border-accent/40 bg-sunken/50 p-3 space-y-2.5">
                  <SearchInput
                    value={pickerQuery}
                    onChange={setPickerQuery}
                    placeholder="搜索 160+ 官方 Service Widget（如 jellyfin、portainer、proxmox、sonarr…）"
                    autoFocus
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto pr-1">
                    {catalogEntries.map(([id, schema]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => addWidget(id)}
                        className="p-2.5 rounded-xl border border-line bg-raised hover:border-accent text-left cursor-pointer transition-colors min-w-0"
                      >
                        <div className="text-[12.5px] font-medium text-fg truncate">{schema.label}</div>
                        <div className="font-mono text-[10.5px] text-faint truncate mt-0.5">
                          {id} · {schema.category}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {widgets.length === 0 ? (
                <EmptyState
                  compact
                  icon={Blocks}
                  title="尚未附加 Service Widget"
                  description="点击右上角「添加组件」按官方模板配置实时指标。"
                />
              ) : (
                <div className="space-y-3">
                  {widgets.map((w, idx) => {
                    const schema = catalog[w.type];
                    const testState = testResults[idx];
                    let allowedFields = schema?.default_allowed_fields || schema?.allowed_fields || [];
                    if (schema?.field_variants && typeof schema.field_variants === 'object') {
                      for (const [variantKey, variantMap] of Object.entries(schema.field_variants)) {
                        const chosen = String(w.fields?.[variantKey] ?? '').trim();
                        if (
                          chosen &&
                          variantMap &&
                          typeof variantMap === 'object' &&
                          Array.isArray((variantMap as any)[chosen])
                        ) {
                          allowedFields = (variantMap as any)[chosen];
                          break;
                        }
                      }
                    }
                    const clearSet = new Set(w.clear_secrets || []);

                    return (
                      <div key={`${w.type}-${idx}`} className="rounded-md border border-line bg-sunken/30 p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Blocks className="size-4 text-accent shrink-0" />
                            <strong className="text-[13.5px] font-semibold text-fg truncate">
                              {schema?.label || w.type}
                            </strong>
                            <Badge mono>{w.type}</Badge>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              size="xs"
                              variant="secondary"
                              icon={Play}
                              loading={Boolean(testState?.loading)}
                              onClick={() => testWidgetAt(idx)}
                            >
                              测试连接
                            </Button>
                            <IconButton
                              icon={ArrowUp}
                              label="上移组件"
                              size="xs"
                              disabled={idx === 0}
                              onClick={() => moveWidget(idx, -1)}
                            />
                            <IconButton
                              icon={ArrowDown}
                              label="下移组件"
                              size="xs"
                              disabled={idx === widgets.length - 1}
                              onClick={() => moveWidget(idx, 1)}
                            />
                            <IconButton
                              icon={Trash2}
                              label="移除组件"
                              size="xs"
                              tone="danger"
                              onClick={() => setWidgets((prev) => prev.filter((_, i) => i !== idx))}
                            />
                          </div>
                        </div>

                        {schema?.notice && <Callout tone="warn">{schema.notice}</Callout>}

                        {testState && !testState.loading && (
                          <Callout
                            tone={testState.ok ? 'ok' : 'bad'}
                            icon={testState.ok ? CheckCircle2 : XCircle}
                            title={testState.message}
                          >
                            {testState.metrics && testState.metrics.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-1.5">
                                {testState.metrics.map((m, mi) => (
                                  <Badge key={mi} mono>
                                    {m.label}: <b className="text-fg">{String(m.value)}</b>
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </Callout>
                        )}

                        {schema?.fields && schema.fields.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {schema.fields.map((field) => {
                              const val = w.fields[field.name];
                              const isSecret = field.kind === 'secret';
                              const savedSecret = Boolean(w.secret_saved?.[field.name]);
                              const markedClear = clearSet.has(field.name);

                              if (field.kind === 'bool') {
                                return (
                                  <div
                                    key={field.name}
                                    className="px-3 py-2 rounded-xl border border-line bg-raised self-start"
                                  >
                                    <Switch
                                      size="sm"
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
                                <Field
                                  key={field.name}
                                  label={field.label}
                                  required={field.required}
                                  hint={field.help}
                                  className={field.kind === 'yaml' ? 'sm:col-span-2' : undefined}
                                  aside={
                                    isSecret && savedSecret ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextClear = new Set(w.clear_secrets || []);
                                          if (nextClear.has(field.name)) nextClear.delete(field.name);
                                          else nextClear.add(field.name);
                                          updateWidget(idx, { clear_secrets: Array.from(nextClear) });
                                        }}
                                        className={cn(
                                          'inline-flex items-center gap-0.5 text-[11px]',
                                          markedClear ? 'text-bad font-medium' : 'text-accent hover:underline'
                                        )}
                                      >
                                        <KeyRound className="size-3" />
                                        {markedClear ? '将清除密钥（撤销）' : '已保存 · 清除'}
                                      </button>
                                    ) : undefined
                                  }
                                >
                                  {field.kind === 'select' && field.options ? (
                                    <Select
                                      value={val ?? ''}
                                      placeholder="默认"
                                      options={field.options}
                                      onChange={(e) =>
                                        updateWidget(idx, {
                                          fields: { ...w.fields, [field.name]: e.target.value },
                                        })
                                      }
                                    />
                                  ) : field.kind === 'yaml' ? (
                                    <Textarea
                                      mono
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
                                    <Input
                                      mono={isSecret || field.name === 'url'}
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
                                </Field>
                              );
                            })}
                          </div>
                        )}

                        {allowedFields.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[12px] text-dim">
                              显示指标字段（建议最多选 4 项，当前 <span className="font-mono text-fg">{w.selected_fields.length}</span> 项）
                            </div>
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
                                    className={cn(
                                      'h-6 px-2 rounded-xs font-mono text-[11.5px] border transition-colors',
                                      active
                                        ? 'bg-accent/10 text-accent border-accent/40 font-medium'
                                        : 'bg-raised text-dim border-line hover:text-fg hover:border-line-2'
                                    )}
                                  >
                                    {af}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <details className="rounded-xl border border-line bg-raised p-3">
                          <summary className="text-[12px] font-medium text-dim cursor-pointer select-none">
                            其他组件 YAML 字段
                          </summary>
                          <Textarea
                            mono
                            className="mt-2"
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
            </div>
          )}

          {/* Advanced Tab */}
          {activeTab === 'advanced' && (
            <div className="space-y-3">
              <Field
                label="额外服务 YAML 字段"
                hint="直接附加到当前服务条目下的自定义 YAML 键值对，如 showStats: true 或自定义参数。"
              >
                <div className="rounded-xl border border-line-2 overflow-hidden">
                  <Suspense fallback={<LoadingBlock label="正在加载 YAML 编辑器…" className="py-12" />}>
                    <LazyCodeEditor
                      value={extra}
                      onChange={setExtra}
                      language="yaml"
                      height="240px"
                      placeholder={'# 例如：\nshowStats: true'}
                    />
                  </Suspense>
                </div>
              </Field>
            </div>
          )}
        </form>
      </Sheet>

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
