import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  Cpu,
  Link2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Unlink,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import {
  Badge,
  Button,
  Callout,
  EmptyState,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  Modal,
  Page,
  PageHeader,
  Panel,
  SearchInput,
  Select,
  Sheet,
  StatusDot,
  Tabs,
  Toolbar,
  useConfirm,
} from '@/ui';

const EMPTY_NODE_FORM = {
  original_name: '',
  name: '',
  url: '',
  token: '',
  secret: '',
};

function MiniBar({ percent, tone = 'accent' }: { percent: number; tone?: 'accent' | 'info' }) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  return (
    <div className="flex items-center gap-2 min-w-[96px]">
      <div className="flex-1 h-1.5 rounded-xs bg-sunken overflow-hidden">
        <div
          className={tone === 'info' ? 'h-full bg-info' : 'h-full bg-accent'}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="font-mono text-[13.5px] text-dim w-11 text-right tabular-nums">{clamped}%</span>
    </div>
  );
}

export function ProxmoxPage() {
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const location = useLocation();

  const [tab, setTab] = useState<'resources' | 'nodes'>(
    location.pathname.endsWith('/nodes') ? 'nodes' : 'resources'
  );
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [nodeFilter, setNodeFilter] = useState('all');
  const [query, setQuery] = useState('');

  const [bindModal, setBindModal] = useState<{ open: boolean; resource: any | null; choice: string }>({
    open: false,
    resource: null,
    choice: '',
  });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [nodeForm, setNodeForm] = useState(EMPTY_NODE_FORM);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [nodeTestResults, setNodeTestResults] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (location.pathname.endsWith('/nodes')) setTab('nodes');
  }, [location.pathname]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setData(await apiFetch<any>(`/proxmox/resources?node=${encodeURIComponent(nodeFilter)}`));
    } catch (err: any) {
      const msg = err?.message || '读取 Proxmox 资源失败。';
      setLoadError(msg);
      pushToast({ kind: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  }, [nodeFilter, pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  const nodes: any[] = data?.nodes || [];
  const services: any[] = data?.service_choices || [];

  const resources = useMemo(() => {
    const list: any[] = data?.resources || [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((r) => `${r.name} ${r.vmid} ${r.node} ${r.type}`.toLowerCase().includes(q));
  }, [data, query]);

  const openNewNode = () => {
    setNodeForm(EMPTY_NODE_FORM);
    setTestMsg(null);
    setSheetOpen(true);
  };

  const openEditNode = (n: any) => {
    setNodeForm({ original_name: n.name, name: n.name, url: n.url, token: n.token || '', secret: '' });
    setTestMsg(null);
    setSheetOpen(true);
  };

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/proxmox/nodes', { method: 'POST', body: nodeForm });
      pushToast({ kind: 'success', message: `Proxmox 节点「${nodeForm.name}」已保存。` });
      setSheetOpen(false);
      setNodeForm(EMPTY_NODE_FORM);
      setTestMsg(null);
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存节点失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestNode = async (payload: any, targetNodeKey?: string) => {
    setBusy(true);
    if (!targetNodeKey) setTestMsg(null);
    try {
      const res = await apiFetch<any>('/proxmox/nodes/test', { method: 'POST', body: payload });
      const msg = { ok: true, text: res.message || '连接成功' };
      if (targetNodeKey) setNodeTestResults((prev) => ({ ...prev, [targetNodeKey]: msg }));
      else setTestMsg(msg);
    } catch (err: any) {
      const msg = { ok: false, text: err?.message || '测试失败。' };
      if (targetNodeKey) setNodeTestResults((prev) => ({ ...prev, [targetNodeKey]: msg }));
      else setTestMsg(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNode = async (n: any) => {
    const hasRefs = (n.references?.length || 0) > 0;
    const ok = await confirm({
      title: `删除 Proxmox 节点「${n.name}」？`,
      message: hasRefs
        ? `当前有 ${n.references.length} 个服务引用此节点，删除时将同步清理引用配置。`
        : '将从 proxmox.yaml 中移除该节点配置。',
      confirmText: '确认删除',
      danger: true,
      requireText: hasRefs ? n.name : undefined,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await apiFetch(`/proxmox/nodes/${encodeURIComponent(n.name)}`, {
        method: 'DELETE',
        body: { clear_references: hasRefs },
      });
      pushToast({ kind: 'success', message: `已删除节点「${n.name}」。` });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除节点失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleBindConfirm = async () => {
    const r = bindModal.resource;
    if (!r || !bindModal.choice) return;
    const [gi, ii] = bindModal.choice.split(':').map(Number);
    setBusy(true);
    try {
      await apiFetch('/proxmox/bind', {
        method: 'POST',
        body: { group_index: gi, item_index: ii, node: r.connection || r.node, vmid: r.vmid, resource_type: r.type },
      });
      setBindModal({ open: false, resource: null, choice: '' });
      pushToast({ kind: 'success', message: `已将 ${r.name} (VMID ${r.vmid}) 绑定至服务卡片。` });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '绑定失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleUnbind = async (gi: number, ii: number, label: string) => {
    const ok = await confirm({
      title: `解除「${label}」的 Proxmox 绑定？`,
      message: '仅移除服务卡片上的 PVE 状态集成，不会删除服务卡片本身。',
      confirmText: '解除绑定',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiFetch('/proxmox/unbind', { method: 'POST', body: { group_index: gi, item_index: ii } });
      pushToast({ kind: 'success', message: '已解除 Proxmox 绑定。' });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '解绑失败。' });
    }
  };

  return (
    <Page width="wide">
      <PageHeader
        title="Proxmox VE 资源发现"
        description="查看集群 QEMU 虚拟机与 LXC 容器实时状态，并绑定至 Homepage 服务卡片。"
        actions={
          <>
            <Button variant="secondary" icon={RefreshCw} loading={loading} onClick={load}>
              刷新
            </Button>
            <Button variant="primary" icon={Plus} onClick={openNewNode}>
              添加节点
            </Button>
          </>
        }
      />

      {loadError && (
        <Callout
          tone="bad"
          title="读取 Proxmox 资源失败"
          className="mb-4"
          action={
            <Button size="sm" variant="secondary" onClick={load}>
              重试
            </Button>
          }
        >
          {loadError}
        </Callout>
      )}

      {data?.errors?.length > 0 && (
        <div className="space-y-2 mb-4">
          {data.errors.map((e: any) => (
            <Callout key={e.node} tone="warn" title={e.node}>
              {e.error}
            </Callout>
          ))}
        </div>
      )}

      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'resources', label: '资源', icon: Cpu, count: data?.resources?.length ?? 0 },
          { value: 'nodes', label: '节点', icon: Server, count: nodes.length },
        ]}
      />

      {loading && !data ? (
        <LoadingBlock label="正在读取 Proxmox 资源…" />
      ) : tab === 'resources' ? (
        nodes.length === 0 ? (
          <EmptyState
            icon={Server}
            title="尚未配置 Proxmox 节点"
            description="在节点管理中添加只读 PVE API Token 即可自动发现 VM 与 LXC。"
            action={
              <Button variant="primary" icon={Plus} onClick={openNewNode}>
                添加 Proxmox 节点
              </Button>
            }
          />
        ) : (
          <>
            <Toolbar>
              <Select className="w-48" value={nodeFilter} onChange={(e) => setNodeFilter(e.target.value)}>
                <option value="all">全部 Proxmox 连接</option>
                {nodes.map((n) => (
                  <option key={n.name} value={n.name}>
                    {n.name}
                  </option>
                ))}
              </Select>
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="搜索名称、VMID、节点…"
                className="flex-1 min-w-[200px] max-w-sm"
              />
              <span className="font-mono text-[14px] text-faint ml-auto">共 {resources.length} 项</span>
            </Toolbar>

            {resources.length === 0 ? (
              <EmptyState compact icon={Cpu} title="没有发现 VM / LXC 资源" />
            ) : (
              <Panel padded={false} className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>类型</th>
                      <th>VMID</th>
                      <th>名称 / 节点</th>
                      <th>状态</th>
                      <th>CPU</th>
                      <th>内存</th>
                      <th>绑定服务</th>
                      <th className="text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resources.map((r) => (
                      <tr key={`${r.node}-${r.vmid}`}>
                        <td>
                          <Badge tone={r.type === 'lxc' ? 'info' : 'accent'} mono>
                            {String(r.type || 'qemu').toUpperCase()}
                          </Badge>
                        </td>
                        <td className="font-mono text-[14.5px] text-fg">{r.vmid}</td>
                        <td>
                          <div className="text-[15.5px] font-medium text-fg">{r.name}</div>
                          <div className="font-mono text-[13px] text-faint">{r.node}</div>
                        </td>
                        <td>
                          <span className="inline-flex items-center gap-1.5 text-[14.5px] text-fg">
                            <StatusDot tone={r.status === 'running' ? 'ok' : 'neutral'} />
                            {r.status}
                          </span>
                        </td>
                        <td>
                          <MiniBar percent={r.cpu_percent} tone="accent" />
                        </td>
                        <td>
                          <MiniBar percent={r.memory_percent} tone="info" />
                        </td>
                        <td>
                          {r.configured ? (
                            <Badge tone="ok" icon={CheckCircle2}>
                              {r.configured_matches[0]?.group} / {r.configured_matches[0]?.service}
                            </Badge>
                          ) : (
                            <span className="text-[14px] text-faint">未绑定</span>
                          )}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {r.configured ? (
                            <Button
                              size="xs"
                              variant="outline-danger"
                              icon={Unlink}
                              onClick={() =>
                                handleUnbind(
                                  r.configured_matches[0].group_index,
                                  r.configured_matches[0].item_index,
                                  r.name
                                )
                              }
                            >
                              解绑
                            </Button>
                          ) : (
                            <Button
                              size="xs"
                              variant="primary"
                              icon={Link2}
                              onClick={() => setBindModal({ open: true, resource: r, choice: '' })}
                            >
                              绑定
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            )}
          </>
        )
      ) : (
        /* Nodes Tab */
        <div className="space-y-4">
          <Toolbar>
            <Button variant="primary" icon={Plus} onClick={openNewNode}>
              新增 Proxmox 节点
            </Button>
          </Toolbar>

          {nodes.length === 0 ? (
            <EmptyState
              icon={Server}
              title="还没有配置 Proxmox 节点"
              description="Token Secret 仅在服务端安全保存，支持重命名级联更新。"
              action={
                <Button variant="primary" icon={Plus} onClick={openNewNode}>
                  新增 Proxmox 节点
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {nodes.map((n) => {
                const tr = nodeTestResults[n.name];
                return (
                  <Panel
                    key={n.name}
                    title={n.name}
                    description={<span className="font-mono text-[14px]">{n.url}</span>}
                    icon={Server}
                    actions={
                      <>
                        <Button
                          size="xs"
                          variant="secondary"
                          icon={Play}
                          disabled={busy}
                          onClick={() => handleTestNode({ original_name: n.name }, n.name)}
                        >
                          测试
                        </Button>
                        <IconButton icon={Pencil} label={`编辑 ${n.name}`} size="sm" onClick={() => openEditNode(n)} />
                        <IconButton
                          icon={Trash2}
                          label={`删除 ${n.name}`}
                          size="sm"
                          tone="danger"
                          disabled={busy}
                          onClick={() => handleDeleteNode(n)}
                        />
                      </>
                    }
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>{n.references?.length || 0} 服务引用</Badge>
                      {n.token && <Badge mono>{n.token}</Badge>}
                    </div>
                    {tr && (
                      <Callout tone={tr.ok ? 'ok' : 'bad'} className="mt-3">
                        {tr.text}
                      </Callout>
                    )}
                  </Panel>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Bind Resource to Service Modal */}
      <Modal
        open={bindModal.open}
        onClose={() => setBindModal({ open: false, resource: null, choice: '' })}
        size="sm"
        icon={Link2}
        title={bindModal.resource ? `绑定 ${bindModal.resource.name} (VMID ${bindModal.resource.vmid})` : '绑定服务'}
        description="选择要关联此 Proxmox 资源的 Homepage 服务卡片"
        footer={
          <>
            <Button variant="ghost" onClick={() => setBindModal({ open: false, resource: null, choice: '' })}>
              取消
            </Button>
            <Button
              variant="primary"
              loading={busy}
              disabled={!bindModal.choice}
              onClick={handleBindConfirm}
            >
              确认绑定
            </Button>
          </>
        }
      >
        {services.length === 0 ? (
          <Callout tone="warn">当前还没有可绑定的服务卡片，请先在首页画布中创建服务。</Callout>
        ) : (
          <Field label="目标服务卡片">
            <Select
              value={bindModal.choice}
              onChange={(e) => setBindModal((prev) => ({ ...prev, choice: e.target.value }))}
            >
              <option value="">请选择服务…</option>
              {services.map((s) => (
                <option key={`${s.group_index}:${s.item_index}`} value={`${s.group_index}:${s.item_index}`}>
                  {s.group} / {s.service}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </Modal>

      {/* Node Create / Edit Sheet */}
      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        width="sm"
        eyebrow="proxmox.yaml"
        title={nodeForm.original_name ? `编辑节点 · ${nodeForm.original_name}` : '新增 Proxmox 节点'}
        description="Token Secret 仅在服务端安全保存，支持重命名级联更新"
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              icon={Play}
              disabled={busy || !nodeForm.url}
              onClick={() => handleTestNode(nodeForm)}
            >
              测试连接
            </Button>
            <div className="flex items-center gap-2 ml-auto">
              <Button variant="ghost" onClick={() => setSheetOpen(false)}>
                取消
              </Button>
              <Button type="submit" form="pve-node-form" variant="primary" loading={busy}>
                保存节点
              </Button>
            </div>
          </div>
        }
      >
        <form id="pve-node-form" onSubmit={handleSaveNode} className="space-y-4">
          {testMsg && <Callout tone={testMsg.ok ? 'ok' : 'bad'}>{testMsg.text}</Callout>}

          <Field label="节点名称" required>
            <Input
              mono
              required
              value={nodeForm.name}
              onChange={(e) => setNodeForm({ ...nodeForm, name: e.target.value })}
              placeholder="pve"
              autoFocus
            />
          </Field>

          <Field label="Proxmox URL" required>
            <Input
              mono
              required
              value={nodeForm.url}
              onChange={(e) => setNodeForm({ ...nodeForm, url: e.target.value })}
              placeholder="https://192.0.2.10:8006"
            />
          </Field>

          <Field label="API Token ID" required>
            <Input
              mono
              required
              value={nodeForm.token}
              onChange={(e) => setNodeForm({ ...nodeForm, token: e.target.value })}
              placeholder="homepage@pam!readonly"
            />
          </Field>

          <Field
            label="API Token Secret"
            required={!nodeForm.original_name}
            hint={nodeForm.original_name ? '留空将保持已保存的 Secret 不变' : undefined}
          >
            <Input
              mono
              type="password"
              required={!nodeForm.original_name}
              value={nodeForm.secret}
              onChange={(e) => setNodeForm({ ...nodeForm, secret: e.target.value })}
              autoComplete="new-password"
            />
          </Field>
        </form>
      </Sheet>
    </Page>
  );
}
