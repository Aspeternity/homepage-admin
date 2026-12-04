import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  CheckCircle2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Unlink,
  Wand2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import {
  Badge,
  Button,
  Callout,
  Checkbox,
  EmptyState,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  Page,
  PageHeader,
  Panel,
  SearchInput,
  Select,
  ServiceIcon,
  Sheet,
  StatusDot,
  Tabs,
  Toolbar,
  useConfirm,
} from '@/ui';

const EMPTY_HOST_FORM = {
  original_server: '',
  homepage_server: '',
  display_name: '',
  url: '',
  socket: '',
  public_host: '',
  discovery_override: '',
};

export function DockerPage() {
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();

  const [tab, setTab] = useState<'containers' | 'hosts'>(
    location.pathname.endsWith('/hosts') ? 'hosts' : 'containers'
  );
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [serverFilter, setServerFilter] = useState('all');
  const [showInternal, setShowInternal] = useState(false);
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<'all' | 'running' | 'stopped'>('all');
  const [addedFilter, setAddedFilter] = useState<'all' | 'unadded' | 'added'>('all');

  const [sheetOpen, setSheetOpen] = useState(false);
  const [hostForm, setHostForm] = useState(EMPTY_HOST_FORM);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [hostTestResults, setHostTestResults] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (location.pathname.endsWith('/hosts')) setTab('hosts');
  }, [location.pathname]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiFetch<any>(
        `/docker/containers?server=${encodeURIComponent(serverFilter)}&show_internal=${showInternal}`
      );
      setData(res);
    } catch (err: any) {
      const msg = err?.message || '读取 Docker 容器失败。';
      setLoadError(msg);
      pushToast({ kind: 'error', message: msg });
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

  const openNewHost = () => {
    setHostForm(EMPTY_HOST_FORM);
    setTestMsg(null);
    setSheetOpen(true);
  };

  const openEditHost = (h: any) => {
    setHostForm({
      original_server: h.server,
      homepage_server: h.server,
      display_name: h.display_name || '',
      url: h.url || '',
      socket: h.socket || '',
      public_host: h.public_host || '',
      discovery_override: h.discovery_override || '',
    });
    setTestMsg(null);
    setSheetOpen(true);
  };

  const handleSaveHost = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/docker/hosts', { method: 'POST', body: hostForm });
      pushToast({ kind: 'success', message: `Docker 主机「${hostForm.homepage_server}」已保存。` });
      setSheetOpen(false);
      setHostForm(EMPTY_HOST_FORM);
      setTestMsg(null);
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存 Docker 主机失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleTestHost = async (
    payload: { server?: string; url?: string; discovery_override?: string },
    targetServerKey?: string
  ) => {
    setBusy(true);
    if (!targetServerKey) setTestMsg(null);
    try {
      const res = await apiFetch<any>('/docker/hosts/test', { method: 'POST', body: payload });
      const msg = { ok: true, text: res.message || '连接成功' };
      if (targetServerKey) {
        setHostTestResults((prev) => ({ ...prev, [targetServerKey]: msg }));
      } else {
        setTestMsg(msg);
      }
    } catch (err: any) {
      const msg = { ok: false, text: err?.message || '连接测试失败。' };
      if (targetServerKey) {
        setHostTestResults((prev) => ({ ...prev, [targetServerKey]: msg }));
      } else {
        setTestMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteHost = async (h: any) => {
    const hasRefs = (h.references?.length || 0) > 0;
    const ok = await confirm({
      title: `删除 Docker 主机「${h.server}」？`,
      message: hasRefs
        ? `当前有 ${h.references.length} 个服务引用此主机，删除时将同步清理引用配置。`
        : '将从 docker.yaml 中移除该主机配置。',
      confirmText: '确认删除',
      danger: true,
      requireText: hasRefs ? h.server : undefined,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await apiFetch(`/docker/hosts/${encodeURIComponent(h.server)}`, {
        method: 'DELETE',
        body: { clear_references: hasRefs },
      });
      pushToast({ kind: 'success', message: `已删除 Docker 主机「${h.server}」。` });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除主机失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleUnbind = async (groupIndex: number, itemIndex: number, containerName: string) => {
    const ok = await confirm({
      title: `解除「${containerName}」的容器绑定？`,
      message: '仅移除该服务卡片上的 Docker 运行状态关联，不会删除服务卡片本身。',
      confirmText: '解除绑定',
      danger: true,
    });
    if (!ok) return;
    try {
      await apiFetch('/docker/unbind', { method: 'POST', body: { group_index: groupIndex, item_index: itemIndex } });
      pushToast({ kind: 'success', message: '已解除 Docker 容器绑定。' });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '解绑失败。' });
    }
  };

  const setupDefault = async () => {
    setBusy(true);
    try {
      await apiFetch('/docker/setup-default', { method: 'POST' });
      pushToast({ kind: 'success', message: '已创建 local-docker 默认配置。' });
      await load();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '创建失败。' });
    } finally {
      setBusy(false);
    }
  };

  const hosts: any[] = data?.hosts || [];

  return (
    <Page width="wide">
      <PageHeader
        title="Docker 容器发现"
        description="智能识别 40+ 常见自托管应用图标与 Widget，一键带入首页画布添加服务或管理 Docker 主机。"
        actions={
          <>
            <Button variant="secondary" icon={RefreshCw} loading={loading} onClick={load}>
              刷新
            </Button>
            <Button variant="primary" icon={Plus} onClick={openNewHost}>
              添加主机
            </Button>
          </>
        }
      />

      {loadError && (
        <Callout
          tone="bad"
          title="读取 Docker 信息失败"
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
          {data.errors.map((err: any) => (
            <Callout key={err.server} tone="warn" title={err.name}>
              {err.error}
            </Callout>
          ))}
        </div>
      )}

      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'containers', label: '容器', icon: Box, count: data?.containers?.length ?? 0 },
          { value: 'hosts', label: '主机', icon: Server, count: hosts.length },
        ]}
      />

      {loading && !data ? (
        <LoadingBlock label="正在扫描 Docker 容器…" />
      ) : tab === 'containers' ? (
        hosts.length === 0 ? (
          <EmptyState
            icon={Box}
            title="尚未配置 Docker 主机"
            description="添加一台只读 Docker Socket Proxy 后即可自动发现所有运行中的容器。"
            action={
              <>
                <Button variant="primary" icon={Plus} onClick={openNewHost}>
                  添加 Docker 主机
                </Button>
                <Button variant="secondary" icon={Wand2} loading={busy} onClick={setupDefault}>
                  一键配置 local-docker 默认主机
                </Button>
              </>
            }
          />
        ) : (
          <>
            <Toolbar>
              <Select
                className="w-48"
                value={serverFilter}
                onChange={(e) => setServerFilter(e.target.value)}
              >
                <option value="all">全部 Docker 主机</option>
                {hosts.map((h) => (
                  <option key={h.server} value={h.server}>
                    {h.display_name} ({h.server})
                  </option>
                ))}
              </Select>
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder="搜索容器名、镜像…"
                className="flex-1 min-w-[200px] max-w-sm"
              />
              <Select
                className="w-28"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value as any)}
                options={[
                  { value: 'all', label: '全部状态' },
                  { value: 'running', label: '运行中' },
                  { value: 'stopped', label: '已停止' },
                ]}
              />
              <Select
                className="w-28"
                value={addedFilter}
                onChange={(e) => setAddedFilter(e.target.value as any)}
                options={[
                  { value: 'all', label: '全部容器' },
                  { value: 'unadded', label: '未添加' },
                  { value: 'added', label: '已添加' },
                ]}
              />
              {data?.hidden_internal_count > 0 && (
                <Checkbox
                  checked={showInternal}
                  onChange={setShowInternal}
                  label={`系统组件 (${data.hidden_internal_count})`}
                />
              )}
            </Toolbar>

            {containers.length === 0 ? (
              <EmptyState compact icon={Box} title="没有匹配的容器" description="请尝试调整筛选条件或刷新列表。" />
            ) : (
              <Panel padded={false} className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>容器</th>
                      <th>镜像</th>
                      <th>端口</th>
                      <th>状态</th>
                      <th>已绑定服务</th>
                      <th className="text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {containers.map((c) => (
                      <tr key={`${c.server}-${c.id}`}>
                        <td>
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <StatusDot tone={c.state === 'running' ? 'ok' : 'neutral'} />
                            <ServiceIcon icon={c.suggestion?.icon} name={c.name} size="sm" />
                            <div className="min-w-0">
                              <div className="font-mono text-[15px] font-medium text-fg truncate">{c.name}</div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <Badge>{c.host_name}</Badge>
                                {c.suggestion?.widget && (
                                  <Badge tone="accent" mono>
                                    {c.suggestion.widget}
                                  </Badge>
                                )}
                                {c.homepage_labeled && <Badge tone="info">Labels</Badge>}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="font-mono text-[14px] text-dim max-w-[280px] truncate" title={c.image}>
                          {c.image}
                        </td>
                        <td>
                          {c.ports?.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 max-w-[240px]">
                              {c.ports.slice(0, 3).map((p: any, i: number) => (
                                <Badge key={i} mono>
                                  {p.public ? `${p.public}→` : ''}
                                  {p.private}/{p.type}
                                </Badge>
                              ))}
                              {c.ports.length > 3 && <Badge mono>+{c.ports.length - 3}</Badge>}
                            </div>
                          ) : (
                            <span className="text-faint text-[14px]">—</span>
                          )}
                        </td>
                        <td>
                          <div className="text-[14.5px] font-medium text-fg">{c.state}</div>
                          <div className="text-[13px] text-faint truncate max-w-[160px]">{c.status}</div>
                        </td>
                        <td>
                          {c.configured ? (
                            <Badge tone="ok" icon={CheckCircle2}>
                              {c.configured_matches[0]?.group} / {c.configured_matches[0]?.service}
                            </Badge>
                          ) : (
                            <span className="text-[14px] text-faint">未绑定</span>
                          )}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {c.configured ? (
                            <Button
                              size="xs"
                              variant="outline-danger"
                              icon={Unlink}
                              onClick={() =>
                                handleUnbind(
                                  c.configured_matches[0].group_index,
                                  c.configured_matches[0].item_index,
                                  c.name
                                )
                              }
                            >
                              解绑
                            </Button>
                          ) : (
                            <Button
                              size="xs"
                              variant="primary"
                              icon={Plus}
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
                              导入为服务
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
        /* Hosts Tab */
        <div className="space-y-4">
          <Toolbar>
            <Button variant="primary" icon={Plus} onClick={openNewHost}>
              新增 Docker 主机
            </Button>
            <Button variant="secondary" icon={Wand2} loading={busy} onClick={setupDefault}>
              一键配置 local-docker 默认主机
            </Button>
          </Toolbar>

          {hosts.length === 0 ? (
            <EmptyState
              icon={Server}
              title="还没有配置 Docker 主机"
              description="支持修改名称时自动级联更新 services.yaml 中的引用。"
              action={
                <Button variant="primary" icon={Plus} onClick={openNewHost}>
                  新增 Docker 主机
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {hosts.map((h) => {
                const tr = hostTestResults[h.server];
                return (
                  <Panel
                    key={h.server}
                    title={h.display_name || h.server}
                    description={<span className="font-mono text-[14px]">{h.effective_url || h.socket || '未指定连接串'}</span>}
                    icon={Server}
                    actions={
                      <>
                        <Button
                          size="xs"
                          variant="secondary"
                          icon={Play}
                          disabled={busy || !h.discoverable}
                          onClick={() => handleTestHost({ server: h.server }, h.server)}
                        >
                          测试
                        </Button>
                        <IconButton icon={Pencil} label={`编辑 ${h.server}`} size="sm" onClick={() => openEditHost(h)} />
                        <IconButton
                          icon={Trash2}
                          label={`删除 ${h.server}`}
                          size="sm"
                          tone="danger"
                          disabled={busy}
                          onClick={() => handleDeleteHost(h)}
                        />
                      </>
                    }
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge mono>{h.server}</Badge>
                      <Badge>{h.references?.length || 0} 服务引用</Badge>
                      {h.public_host && <Badge mono>host: {h.public_host}</Badge>}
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

      {/* Host Create / Edit Sheet */}
      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        width="sm"
        eyebrow="docker.yaml"
        title={hostForm.original_server ? `编辑主机 · ${hostForm.original_server}` : '新增 Docker 主机'}
        description="支持修改名称时自动级联更新 services.yaml 中的引用"
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              icon={Play}
              disabled={busy || (!hostForm.url && !hostForm.discovery_override)}
              onClick={() =>
                handleTestHost({
                  server: hostForm.original_server,
                  url: hostForm.url,
                  discovery_override: hostForm.discovery_override,
                })
              }
            >
              测试连接
            </Button>
            <div className="flex items-center gap-2 ml-auto">
              <Button variant="ghost" onClick={() => setSheetOpen(false)}>
                取消
              </Button>
              <Button type="submit" form="docker-host-form" variant="primary" loading={busy}>
                保存主机
              </Button>
            </div>
          </div>
        }
      >
        <form id="docker-host-form" onSubmit={handleSaveHost} className="space-y-4">
          {testMsg && <Callout tone={testMsg.ok ? 'ok' : 'bad'}>{testMsg.text}</Callout>}

          <Field label="docker.yaml 名称" required>
            <Input
              mono
              required
              value={hostForm.homepage_server}
              onChange={(e) => setHostForm({ ...hostForm, homepage_server: e.target.value })}
              placeholder="my-docker"
              autoFocus
            />
          </Field>

          <Field label="显示名称（可选）">
            <Input
              value={hostForm.display_name}
              onChange={(e) => setHostForm({ ...hostForm, display_name: e.target.value })}
              placeholder="主服务器 Docker"
            />
          </Field>

          <Field label="Docker Socket Proxy URL">
            <Input
              mono
              value={hostForm.url}
              onChange={(e) => setHostForm({ ...hostForm, url: e.target.value })}
              placeholder="http://192.0.2.10:2375"
            />
          </Field>

          <Field label="访问主机 IP/域名" hint="用于导入服务时自动生成推荐访问地址">
            <Input
              mono
              value={hostForm.public_host}
              onChange={(e) => setHostForm({ ...hostForm, public_host: e.target.value })}
              placeholder="192.0.2.10"
            />
          </Field>

          <Field label="Admin 发现覆盖 URL（可选）" hint="留空则直接使用上方 Proxy URL">
            <Input
              mono
              value={hostForm.discovery_override}
              onChange={(e) => setHostForm({ ...hostForm, discovery_override: e.target.value })}
              placeholder="http://socket-proxy:2375"
            />
          </Field>
        </form>
      </Sheet>
    </Page>
  );
}
