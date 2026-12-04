import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  CheckCircle2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
  Unlink,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { SlideOver } from '@/components/SlideOver';
import { ServiceIcon } from '@/components/ServiceIcon';

export function DockerPage() {
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [serverFilter, setServerFilter] = useState('all');
  const [showInternal, setShowInternal] = useState(false);
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<'all' | 'running' | 'stopped'>('all');
  const [addedFilter, setAddedFilter] = useState<'all' | 'unadded' | 'added'>('all');

  const [hostsOpen, setHostsOpen] = useState(false);
  const [hostForm, setHostForm] = useState({
    original_server: '',
    homepage_server: '',
    display_name: '',
    url: '',
    socket: '',
    public_host: '',
    discovery_override: '',
  });
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<any>(
        `/docker/containers?server=${encodeURIComponent(serverFilter)}&show_internal=${showInternal}`
      );
      setData(res);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '读取 Docker 容器失败。' });
    } finally {
      setLoading(false);
    }
  }, [serverFilter, showInternal, pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  const containers = useMemo(() => {
    const list: any[] = data?.containers || [];
    const q = query.trim().toLowerCase();
    return list.filter((c) => {
      if (stateFilter === 'running' && c.state !== 'running') return false;
      if (stateFilter === 'stopped' && c.state === 'running') return false;
      if (addedFilter === 'added' && !c.configured) return false;
      if (addedFilter === 'unadded' && c.configured) return false;
      if (!q) return true;
      return `${c.name} ${c.image} ${c.server} ${c.host_name}`.toLowerCase().includes(q);
    });
  }, [data, query, stateFilter, addedFilter]);

  const handleSaveHost = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/docker/hosts', { method: 'POST', body: hostForm });
      pushToast({ kind: 'success', message: `Docker 主机「${hostForm.homepage_server}」已保存。` });
      setHostForm({
        original_server: '',
        homepage_server: '',
        display_name: '',
        url: '',
        socket: '',
        public_host: '',
        discovery_override: '',
      });
      setTestMsg(null);
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存 Docker 主机失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestHost = async (payload: { server?: string; url?: string; discovery_override?: string }) => {
    setBusy(true);
    setTestMsg(null);
    try {
      const res = await apiFetch<any>('/docker/hosts/test', { method: 'POST', body: payload });
      setTestMsg({ ok: true, text: res.message });
    } catch (err: any) {
      setTestMsg({ ok: false, text: err?.message || '连接测试失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteHost = async (server: string, clearRefs: boolean) => {
    setBusy(true);
    try {
      await apiFetch(`/docker/hosts/${encodeURIComponent(server)}`, {
        method: 'DELETE',
        body: { clear_references: clearRefs },
      });
      pushToast({ kind: 'success', message: `已删除 Docker 主机「${server}」。` });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除主机失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleUnbind = async (groupIndex: number, itemIndex: number) => {
    try {
      await apiFetch('/docker/unbind', { method: 'POST', body: { group_index: groupIndex, item_index: itemIndex } });
      pushToast({ kind: 'success', message: '已解除 Docker 容器绑定。' });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '解绑失败。' });
    }
  };

  const setupDefault = async () => {
    try {
      await apiFetch('/docker/setup-default', { method: 'POST' });
      pushToast({ kind: 'success', message: '已创建 local-docker 默认配置。' });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '创建失败。' });
    }
  };

  const hosts: any[] = data?.hosts || [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Docker 容器发现</h1>
          <p className="text-xs text-muted mt-0.5">
            智能识别 40+ 常见自托管应用图标与 Widget，一键带入首页画布添加服务
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-secondary" onClick={() => setHostsOpen(true)}>
            <Server className="w-3.5 h-3.5" />
            主机管理 ({hosts.length})
          </button>
          <button type="button" className="btn btn-secondary" onClick={load} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </header>

      {data?.errors?.length > 0 && (
        <div className="space-y-1.5">
          {data.errors.map((err: any) => (
            <div key={err.server} className="text-xs px-3 py-2 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
              <b>{err.name}</b>：{err.error}
            </div>
          ))}
        </div>
      )}

      {hosts.length === 0 && !loading ? (
        <div className="card p-10 text-center border-dashed space-y-3">
          <Box className="w-8 h-8 text-muted mx-auto" />
          <h2 className="text-base font-semibold text-ink">尚未配置 Docker 主机</h2>
          <p className="text-xs text-muted">添加一台只读 Docker Socket Proxy 后即可自动发现所有运行中的容器。</p>
          <div className="flex justify-center gap-2">
            <button type="button" className="btn btn-primary" onClick={() => setHostsOpen(true)}>
              <Plus className="w-4 h-4" />
              添加 Docker 主机
            </button>
            <button type="button" className="btn btn-secondary" onClick={setupDefault}>
              创建 local-docker 默认配置
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="card p-3 flex flex-wrap items-center gap-2.5">
            <select
              className="select w-44 h-8 text-xs"
              value={serverFilter}
              onChange={(e) => setServerFilter(e.target.value)}
            >
              <option value="all">全部 Docker 主机</option>
              {hosts.map((h) => (
                <option key={h.server} value={h.server}>
                  {h.display_name} ({h.server})
                </option>
              ))}
            </select>
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                className="input pl-8 h-8 text-xs"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索容器名、镜像…"
              />
            </div>
            <select
              className="select w-28 h-8 text-xs"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value as any)}
            >
              <option value="all">全部状态</option>
              <option value="running">运行中</option>
              <option value="stopped">已停止</option>
            </select>
            <select
              className="select w-28 h-8 text-xs"
              value={addedFilter}
              onChange={(e) => setAddedFilter(e.target.value as any)}
            >
              <option value="all">全部容器</option>
              <option value="unadded">未添加</option>
              <option value="added">已添加</option>
            </select>
            {data?.hidden_internal_count > 0 && (
              <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={showInternal}
                  onChange={(e) => setShowInternal(e.target.checked)}
                />
                系统组件 ({data.hidden_internal_count})
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {containers.map((c) => (
              <article key={`${c.server}-${c.id}`} className="card p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ServiceIcon icon={c.suggestion?.icon} name={c.name} size="md" />
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-ink truncate">{c.name}</h3>
                        <p className="text-[11px] text-muted truncate">{c.image}</p>
                      </div>
                    </div>
                    <span className={`badge ${c.state === 'running' ? 'badge-ok' : ''}`}>
                      {c.state}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    <span className="badge">{c.host_name}</span>
                    {c.suggestion?.widget && <span className="badge badge-accent">Widget: {c.suggestion.widget}</span>}
                    {c.homepage_labeled && <span className="badge badge-accent">Labels</span>}
                    {c.configured && <span className="badge badge-ok">已添加</span>}
                  </div>

                  <div className="text-xs text-muted">{c.status}</div>

                  {c.ports?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {c.ports.slice(0, 4).map((p: any, i: number) => (
                        <code key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-surface-2 text-muted">
                          {p.public ? `${p.public}→` : ''}{p.private}/{p.type}
                        </code>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-line flex items-center justify-between gap-2">
                  {c.configured ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                      <span className="text-xs text-ok flex items-center gap-1 truncate">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        {c.configured_matches[0]?.group} / {c.configured_matches[0]?.service}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger-outline"
                        onClick={() =>
                          handleUnbind(
                            c.configured_matches[0].group_index,
                            c.configured_matches[0].item_index
                          )
                        }
                      >
                        <Unlink className="w-3 h-3" />
                        解绑
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary w-full"
                      onClick={() =>
                        navigate('/compose', {
                          state: {
                            prefillService: {
                              name: c.suggestion?.name || c.name,
                              href: c.suggestion?.href || '',
                              icon: c.suggestion?.icon || '',
                              description: c.suggestion?.description || '',
                              server: c.server,
                              container: c.name,
                              widgetType: c.suggestion?.widget || '',
                              groupIndex: c.suggestion?.group_index ?? 0,
                            },
                          },
                        })
                      }
                    >
                      <Plus className="w-3.5 h-3.5" />
                      导入到首页画布
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {/* Docker Hosts SlideOver */}
      <SlideOver
        open={hostsOpen}
        title="Docker 主机管理（docker.yaml）"
        subtitle="支持修改名称时自动级联更新 services.yaml 中的引用"
        onClose={() => setHostsOpen(false)}
        widthClass="max-w-xl"
      >
        <div className="space-y-3">
          {hosts.map((h) => (
            <div key={h.server} className="card p-3.5 flex items-center justify-between gap-2 bg-surface-2/30">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <strong className="text-sm text-ink">{h.display_name}</strong>
                  <code className="text-[11px] text-muted">{h.server}</code>
                  <span className="badge">{h.references.length} 服务引用</span>
                </div>
                <div className="text-xs text-muted truncate mt-0.5">{h.effective_url || h.socket}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={busy || !h.discoverable}
                  onClick={() => handleTestHost({ server: h.server })}
                >
                  <Play className="w-3 h-3" />
                  测试
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() =>
                    setHostForm({
                      original_server: h.server,
                      homepage_server: h.server,
                      display_name: h.display_name,
                      url: h.url,
                      socket: h.socket,
                      public_host: h.public_host,
                      discovery_override: h.discovery_override,
                    })
                  }
                >
                  编辑
                </button>
                <button
                  type="button"
                  className="p-1.5 rounded text-muted hover:text-danger"
                  disabled={busy}
                  onClick={() => handleDeleteHost(h.server, h.references.length > 0)}
                  title="删除主机"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleSaveHost} className="card p-4 space-y-3 border-accent/30">
          <h3 className="text-sm font-semibold text-ink">
            {hostForm.original_server ? `编辑主机 · ${hostForm.original_server}` : '新增 Docker 主机'}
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
              <span className="text-xs text-muted">docker.yaml 名称 *</span>
              <input
                className="input"
                required
                value={hostForm.homepage_server}
                onChange={(e) => setHostForm({ ...hostForm, homepage_server: e.target.value })}
                placeholder="my-docker"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">显示名称（可选）</span>
              <input
                className="input"
                value={hostForm.display_name}
                onChange={(e) => setHostForm({ ...hostForm, display_name: e.target.value })}
                placeholder="主服务器 Docker"
              />
            </label>
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-xs text-muted">Docker Socket Proxy URL</span>
              <input
                className="input"
                value={hostForm.url}
                onChange={(e) => setHostForm({ ...hostForm, url: e.target.value })}
                placeholder="http://192.0.2.10:2375"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">访问主机 IP/域名（用于导入建议）</span>
              <input
                className="input"
                value={hostForm.public_host}
                onChange={(e) => setHostForm({ ...hostForm, public_host: e.target.value })}
                placeholder="192.0.2.10"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-muted">Admin 发现覆盖 URL（可选）</span>
              <input
                className="input"
                value={hostForm.discovery_override}
                onChange={(e) => setHostForm({ ...hostForm, discovery_override: e.target.value })}
                placeholder="留空则直接使用上方 URL"
              />
            </label>
          </div>
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || (!hostForm.url && !hostForm.discovery_override)}
              onClick={() =>
                handleTestHost({
                  server: hostForm.original_server,
                  url: hostForm.url,
                  discovery_override: hostForm.discovery_override,
                })
              }
            >
              <Play className="w-3.5 h-3.5" />
              测试连接
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              保存主机
            </button>
          </div>
        </form>
      </SlideOver>
    </div>
  );
}
