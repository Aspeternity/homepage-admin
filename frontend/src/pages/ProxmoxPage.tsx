import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Link2, Play, Plus, RefreshCw, Server, Trash2, Unlink } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { SlideOver } from '@/components/SlideOver';

export function ProxmoxPage() {
  const { pushToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [nodeFilter, setNodeFilter] = useState('all');
  const [nodesOpen, setNodesOpen] = useState(false);
  const [bindSelections, setBindSelections] = useState<Record<string, string>>({});
  const [nodeForm, setNodeForm] = useState({
    original_name: '',
    name: '',
    url: '',
    token: '',
    secret: '',
  });
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiFetch<any>(`/proxmox/resources?node=${encodeURIComponent(nodeFilter)}`));
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '读取 Proxmox 资源失败。' });
    } finally {
      setLoading(false);
    }
  }, [nodeFilter, pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/proxmox/nodes', { method: 'POST', body: nodeForm });
      pushToast({ kind: 'success', message: `Proxmox 节点「${nodeForm.name}」已保存。` });
      setNodeForm({ original_name: '', name: '', url: '', token: '', secret: '' });
      setTestMsg(null);
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存节点失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestNode = async (payload: any) => {
    setBusy(true);
    setTestMsg(null);
    try {
      const res = await apiFetch<any>('/proxmox/nodes/test', { method: 'POST', body: payload });
      setTestMsg({ ok: true, text: res.message });
    } catch (err: any) {
      setTestMsg({ ok: false, text: err?.message || '测试失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNode = async (name: string, clearRefs: boolean) => {
    setBusy(true);
    try {
      await apiFetch(`/proxmox/nodes/${encodeURIComponent(name)}`, {
        method: 'DELETE',
        body: { clear_references: clearRefs },
      });
      pushToast({ kind: 'success', message: `已删除节点「${name}」。` });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除节点失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleBind = async (r: any) => {
    const key = `${r.node}-${r.vmid}`;
    const choice = bindSelections[key];
    if (!choice) return;
    const [gi, ii] = choice.split(':').map(Number);
    try {
      await apiFetch('/proxmox/bind', {
        method: 'POST',
        body: { group_index: gi, item_index: ii, node: r.connection || r.node, vmid: r.vmid, resource_type: r.type },
      });
      pushToast({ kind: 'success', message: `已将 ${r.name} (VMID ${r.vmid}) 绑定至服务卡片。` });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '绑定失败。' });
    }
  };

  const handleUnbind = async (gi: number, ii: number) => {
    try {
      await apiFetch('/proxmox/unbind', { method: 'POST', body: { group_index: gi, item_index: ii } });
      pushToast({ kind: 'success', message: '已解除 Proxmox 绑定。' });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '解绑失败。' });
    }
  };

  const nodes: any[] = data?.nodes || [];
  const resources: any[] = data?.resources || [];
  const services: any[] = data?.service_choices || [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Proxmox VE 资源发现</h1>
          <p className="text-xs text-muted mt-0.5">
            查看集群 QEMU 虚拟机与 LXC 容器实时状态，并关联至 Homepage 服务卡片
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-secondary" onClick={() => setNodesOpen(true)}>
            <Server className="w-3.5 h-3.5" />
            节点管理 ({nodes.length})
          </button>
          <button type="button" className="btn btn-secondary" onClick={load} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </header>

      {data?.errors?.length > 0 && (
        <div className="space-y-1.5">
          {data.errors.map((e: any) => (
            <div key={e.node} className="text-xs px-3 py-2 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
              <b>{e.node}</b>：{e.error}
            </div>
          ))}
        </div>
      )}

      {nodes.length === 0 && !loading ? (
        <div className="card p-10 text-center border-dashed space-y-3">
          <Server className="w-8 h-8 text-muted mx-auto" />
          <h2 className="text-base font-semibold text-ink">尚未配置 Proxmox 节点</h2>
          <p className="text-xs text-muted">在节点管理中添加只读 PVE API Token 即可自动发现 VM 与 LXC。</p>
          <button type="button" className="btn btn-primary" onClick={() => setNodesOpen(true)}>
            <Plus className="w-4 h-4" />
            添加 Proxmox 节点
          </button>
        </div>
      ) : (
        <>
          <div className="card p-3 flex items-center gap-2.5">
            <select
              className="select w-48 h-8 text-xs"
              value={nodeFilter}
              onChange={(e) => setNodeFilter(e.target.value)}
            >
              <option value="all">全部 Proxmox 连接</option>
              {nodes.map((n) => (
                <option key={n.name} value={n.name}>
                  {n.name}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted">发现 {resources.length} 台 VM / LXC</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {resources.map((r) => {
              const key = `${r.node}-${r.vmid}`;
              return (
                <article key={key} className="card p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="badge uppercase">{r.type}</span>
                          <h3 className="text-sm font-semibold text-ink truncate">{r.name}</h3>
                        </div>
                        <p className="text-[11px] text-muted mt-0.5">
                          节点 {r.node} · VMID {r.vmid}
                        </p>
                      </div>
                      <span className={`badge ${r.status === 'running' ? 'badge-ok' : ''}`}>
                        {r.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2 rounded-lg bg-surface-2/60 flex items-center justify-between">
                        <span className="text-muted flex items-center gap-1">
                          <Cpu className="w-3 h-3" /> CPU
                        </span>
                        <b className="text-ink">{r.cpu_percent}%</b>
                      </div>
                      <div className="p-2 rounded-lg bg-surface-2/60 flex items-center justify-between">
                        <span className="text-muted">内存</span>
                        <b className="text-ink">{r.memory_percent}%</b>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-line">
                    {r.configured ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-ok flex items-center gap-1 truncate">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          {r.configured_matches[0]?.group} / {r.configured_matches[0]?.service}
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger-outline"
                          onClick={() =>
                            handleUnbind(
                              r.configured_matches[0].group_index,
                              r.configured_matches[0].item_index
                            )
                          }
                        >
                          <Unlink className="w-3 h-3" />
                          解绑
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <select
                          className="select h-8 text-xs flex-1"
                          value={bindSelections[key] || ''}
                          onChange={(e) => setBindSelections({ ...bindSelections, [key]: e.target.value })}
                          aria-label={`选择要绑定 ${r.name} 的服务`}
                        >
                          <option value="">关联到已有服务…</option>
                          {services.map((s) => (
                            <option key={`${s.group_index}:${s.item_index}`} value={`${s.group_index}:${s.item_index}`}>
                              {s.group} / {s.service}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary shrink-0"
                          disabled={!bindSelections[key]}
                          onClick={() => handleBind(r)}
                        >
                          <Link2 className="w-3 h-3" />
                          绑定
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <SlideOver
        open={nodesOpen}
        title="Proxmox 节点管理（proxmox.yaml）"
        subtitle="Token Secret 仅在服务端安全保存，支持重命名级联更新"
        onClose={() => setNodesOpen(false)}
        widthClass="max-w-xl"
      >
        <div className="space-y-2.5">
          {nodes.map((n) => (
            <div key={n.name} className="card p-3.5 flex items-center justify-between gap-2 bg-surface-2/30">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <strong className="text-sm text-ink">{n.name}</strong>
                  <span className="badge">{n.references.length} 服务引用</span>
                </div>
                <div className="text-xs text-muted truncate mt-0.5">{n.url}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={busy}
                  onClick={() => handleTestNode({ original_name: n.name })}
                >
                  <Play className="w-3 h-3" />
                  测试
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() =>
                    setNodeForm({ original_name: n.name, name: n.name, url: n.url, token: n.token, secret: '' })
                  }
                >
                  编辑
                </button>
                <button
                  type="button"
                  className="p-1.5 rounded text-muted hover:text-danger"
                  disabled={busy}
                  onClick={() => handleDeleteNode(n.name, n.references.length > 0)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleSaveNode} className="card p-4 space-y-3 border-accent/30">
          <h3 className="text-sm font-semibold text-ink">
            {nodeForm.original_name ? `编辑节点 · ${nodeForm.original_name}` : '新增 Proxmox 节点'}
          </h3>
          {testMsg && (
            <div
              className={`text-xs px-3 py-2 rounded-lg border ${
                testMsg.ok
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
              }`}
            >
              {testMsg.text}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">节点名称 *</span>
              <input className="input" required value={nodeForm.name} onChange={(e) => setNodeForm({ ...nodeForm, name: e.target.value })} placeholder="pve" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Proxmox URL *</span>
              <input className="input" required value={nodeForm.url} onChange={(e) => setNodeForm({ ...nodeForm, url: e.target.value })} placeholder="https://192.0.2.10:8006" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">API Token ID *</span>
              <input className="input" required value={nodeForm.token} onChange={(e) => setNodeForm({ ...nodeForm, token: e.target.value })} placeholder="homepage@pam!readonly" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">API Token Secret {nodeForm.original_name ? '（留空保持）' : '*'}</span>
              <input className="input" type="password" required={!nodeForm.original_name} value={nodeForm.secret} onChange={(e) => setNodeForm({ ...nodeForm, secret: e.target.value })} autoComplete="new-password" />
            </label>
          </div>
          <div className="flex items-center justify-between pt-1">
            <button type="button" className="btn btn-secondary" disabled={busy || !nodeForm.url} onClick={() => handleTestNode(nodeForm)}>
              <Play className="w-3.5 h-3.5" />
              测试连接
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              保存节点
            </button>
          </div>
        </form>
      </SlideOver>
    </div>
  );
}
