import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { BackupEntry } from '@/types';
import {
  Badge,
  Button,
  Callout,
  DiffModal,
  EmptyState,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  Menu,
  Modal,
  Page,
  PageHeader,
  Panel,
  SearchInput,
  Select,
  Stat,
  Toolbar,
  useConfirm,
} from '@/ui';

function dateKeyOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10) || '未知日期';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function timeOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

export function BackupsPage() {
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const [searchParams] = useSearchParams();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [kindFilter, setKindFilter] = useState('');
  const [fileFilter, setFileFilter] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const [snapshotNote, setSnapshotNote] = useState('');
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [limitVal, setLimitVal] = useState(50);
  const [busy, setBusy] = useState(false);

  const [diffState, setDiffState] = useState<{ open: boolean; title: string; diff: string }>({
    open: false,
    title: '',
    diff: '',
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const res = await apiFetch<any>('/backups');
      setData(res);
      if (res.policy?.limit) setLimitVal(res.policy.limit);
    } catch (err: any) {
      const msg = err?.message || '加载备份列表失败。';
      setLoadError(msg);
      pushToast({ kind: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    load();
  }, [load]);

  const backups: BackupEntry[] = useMemo(() => {
    const list: BackupEntry[] = data?.backups || [];
    const q = query.trim().toLowerCase();
    return list.filter((b) => {
      if (kindFilter && b.kind !== kindFilter) return false;
      if (fileFilter && !b.files.includes(fileFilter)) return false;
      if (!q) return true;
      return `${b.id} ${b.note} ${b.action} ${b.actor} ${b.files.join(' ')}`.toLowerCase().includes(q);
    });
  }, [data, query, kindFilter, fileFilter]);

  const timelineGroups = useMemo(() => {
    const map = new Map<string, BackupEntry[]>();
    for (const b of backups) {
      const day = dateKeyOf(b.created_at);
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(b);
    }
    return Array.from(map.entries());
  }, [backups]);

  const createSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<any>('/backups/snapshot', {
        method: 'POST',
        body: { note: snapshotNote.trim() },
      });
      setData(res);
      setSnapshotNote('');
      setSnapshotOpen(false);
      pushToast({ kind: 'success', message: `已创建完整快照 ${res.backup_id}。` });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '创建快照失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('note', `导入自 ${file.name}`);
      const res = await apiFetch<any>('/backups/import', { method: 'POST', formData: fd });
      setData(res);
      pushToast({ kind: 'success', message: `ZIP 备份已导入为受保护快照 ${res.backup_id}。` });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '导入 ZIP 失败。' });
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const togglePin = async (b: BackupEntry) => {
    try {
      setData(
        await apiFetch<any>(`/backups/${encodeURIComponent(b.id)}/pin`, {
          method: 'POST',
          body: { pinned: !b.pinned },
        })
      );
      pushToast({ kind: 'success', message: !b.pinned ? '已设为固定保护备份。' : '已取消固定保护。' });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '更新保护状态失败。' });
    }
  };

  const openDiff = async (backupId: string, filename: string) => {
    try {
      const res = await apiFetch<any>(
        `/backups/${encodeURIComponent(backupId)}/diff/${encodeURIComponent(filename)}`
      );
      setDiffState({ open: true, title: `对比 ${backupId} · ${filename}`, diff: res.diff });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '读取差异失败。' });
    }
  };

  const handleRestoreAll = async (b: BackupEntry) => {
    const ok = await confirm({
      title: `恢复快照 ${b.id}？`,
      message: `将恢复该快照中的 ${b.files.length} 个配置文件，恢复前会自动创建一个受保护的当前配置快照。`,
      confirmText: '确认恢复',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await apiFetch<any>(`/backups/${encodeURIComponent(b.id)}/restore`, {
        method: 'POST',
        body: {},
      });
      setData(res);
      pushToast({ kind: 'success', message: res.message || '快照恢复成功。' });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '恢复失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFile = async (b: BackupEntry, fname: string) => {
    const ok = await confirm({
      title: `恢复单文件 ${fname}？`,
      message: `将使用备份 ${b.id} 中的 ${fname} 覆盖当前文件（覆盖前自动备份）。`,
      confirmText: '恢复此文件',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await apiFetch<any>(`/backups/${encodeURIComponent(b.id)}/restore`, {
        method: 'POST',
        body: { filename: fname },
      });
      setData(res);
      pushToast({ kind: 'success', message: res.message || `已恢复 ${fname}。` });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '恢复文件失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOne = async (b: BackupEntry) => {
    if (b.pinned) return;
    const ok = await confirm({
      title: `删除备份 ${b.id}？`,
      message: '删除后无法再从该版本恢复。',
      confirmText: '确认删除',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      setData(await apiFetch<any>(`/backups/${encodeURIComponent(b.id)}`, { method: 'DELETE' }));
      pushToast({ kind: 'success', message: `备份 ${b.id} 已删除。` });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除失败。' });
    } finally {
      setBusy(false);
    }
  };

  const handleClearUnprotected = async () => {
    const ok = await confirm({
      title: '清空全部未保护备份？',
      message: '将永久删除所有未固定的备份记录（受保护/固定备份会被保留）。',
      confirmText: '确认清空',
      danger: true,
      requireText: 'CLEAR',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await apiFetch<any>('/backups', { method: 'DELETE' });
      setData(res);
      pushToast({ kind: 'success', message: `已清理 ${res.deleted_count} 份未保护备份。` });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '清理失败。' });
    } finally {
      setBusy(false);
    }
  };

  const savePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setData(await apiFetch<any>('/backups/policy', { method: 'POST', body: { backup_limit: limitVal } }));
      setPolicyOpen(false);
      pushToast({ kind: 'success', message: `自动备份保留上限已更新为 ${limitVal} 组。` });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '更新策略失败。' });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Page>
        <LoadingBlock label="正在加载备份中心…" />
      </Page>
    );
  }

  if (loadError || !data) {
    return (
      <Page>
        <Callout
          tone="bad"
          title="加载备份列表失败"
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

  return (
    <Page width="wide">
      <PageHeader
        title="备份中心"
        description="每次配置写入前均会原子备份；支持按文件对比差异、一键恢复、ZIP 导入导出与保留策略。"
        actions={
          <>
            <input ref={fileInputRef} type="file" accept=".zip" className="hidden" onChange={handleUploadZip} />
            <Button variant="secondary" icon={Upload} disabled={busy} onClick={() => fileInputRef.current?.click()}>
              导入 ZIP
            </Button>
            <Button variant="secondary" icon={Settings2} onClick={() => setPolicyOpen(true)}>
              策略设置
            </Button>
            <Button variant="outline-danger" icon={Trash2} disabled={busy} onClick={handleClearUnprotected}>
              清空
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setSnapshotOpen(true)}>
              立即快照
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <Stat label="备份总数" value={data.stats.count} icon={Archive} />
        <Stat label="占用空间" value={data.stats.size_label} />
        <Stat label="受保护快照" value={data.stats.protected} tone="warn" icon={Pin} />
        <Stat label="保留上限" value={`${data.policy.limit} 组`} hint="超出后自动清理最早未固定备份" />
      </div>

      <Toolbar>
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="搜索备份备注、ID、操作来源或文件名…"
          className="flex-1 min-w-[200px]"
        />
        <Select className="w-36" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
          <option value="">全部类型</option>
          <option value="auto">自动备份</option>
          <option value="manual">手动快照</option>
          <option value="pre_restore">恢复前保护</option>
        </Select>
        <Select className="w-40" value={fileFilter} onChange={(e) => setFileFilter(e.target.value)}>
          <option value="">全部文件</option>
          {(data.allowed_files || []).map((f: string) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </Select>
      </Toolbar>

      {timelineGroups.length === 0 ? (
        <EmptyState icon={Archive} title="没有匹配的备份记录" description="尝试调整筛选条件或点击右上角「立即快照」。" />
      ) : (
        <div className="space-y-6">
          {timelineGroups.map(([day, list]) => (
            <div key={day} className="space-y-2">
              <div className="eyebrow px-1">{day}</div>
              <Panel padded={false}>
                <div className="divide-y divide-line">
                  {list.map((b) => {
                    const expanded = Boolean(expandedIds[b.id]);
                    return (
                      <div key={b.id} className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-3">
                          <IconButton
                            icon={expanded ? ChevronDown : ChevronRight}
                            label={expanded ? '收起文件列表' : '展开文件列表'}
                            size="xs"
                            onClick={() => setExpandedIds((prev) => ({ ...prev, [b.id]: !prev[b.id] }))}
                          />

                          <span className="font-mono text-[14.5px] text-fg tabular-nums w-20 shrink-0">
                            {timeOf(b.created_at)}
                          </span>

                          <Badge tone={b.kind === 'manual' ? 'accent' : b.kind === 'pre_restore' ? 'info' : 'neutral'}>
                            {b.kind_label}
                          </Badge>

                          {b.pinned && (
                            <Badge tone="warn" icon={Pin}>
                              已固定
                            </Badge>
                          )}

                          <div className="flex-1 min-w-[200px]">
                            <div className="text-[15.5px] font-medium text-fg truncate">
                              {b.note || b.action || b.id}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-[13.5px] text-faint font-mono mt-0.5">
                              <span>{b.id}</span>
                              {b.actor && <span>@{b.actor}</span>}
                              {b.action && b.note && <span>{b.action}</span>}
                              <span>{b.files.length} 文件</span>
                              <span>{b.size_label}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              size="xs"
                              variant="secondary"
                              icon={Eye}
                              onClick={() => {
                                if (b.files.length === 1) openDiff(b.id, b.files[0]);
                                else setExpandedIds((prev) => ({ ...prev, [b.id]: true }));
                              }}
                            >
                              对比
                            </Button>
                            <Menu
                              width={180}
                              trigger={({ onClick, open }) => (
                                <IconButton
                                  icon={MoreHorizontal}
                                  label={`备份 ${b.id} 操作`}
                                  size="sm"
                                  active={open}
                                  onClick={onClick}
                                />
                              )}
                              items={[
                                {
                                  label: '对比文件差异',
                                  icon: Eye,
                                  onSelect: () => {
                                    if (b.files.length === 1) openDiff(b.id, b.files[0]);
                                    else setExpandedIds((prev) => ({ ...prev, [b.id]: true }));
                                  },
                                },
                                {
                                  label: '恢复全部文件',
                                  icon: RotateCcw,
                                  onSelect: () => handleRestoreAll(b),
                                },
                                {
                                  label: '下载 ZIP',
                                  icon: Download,
                                  onSelect: () => {
                                    window.location.href = `/api/v1/backups/${encodeURIComponent(b.id)}/download`;
                                  },
                                },
                                {
                                  label: b.pinned ? '取消固定保护' : '固定为受保护',
                                  icon: b.pinned ? PinOff : Pin,
                                  onSelect: () => togglePin(b),
                                },
                                {
                                  label: '删除备份',
                                  icon: Trash2,
                                  danger: true,
                                  separator: true,
                                  disabled: b.pinned,
                                  hint: b.pinned ? '已固定' : undefined,
                                  onSelect: () => handleDeleteOne(b),
                                },
                              ]}
                            />
                          </div>
                        </div>

                        {expanded && (
                          <div className="mt-3 ml-8 grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {b.files.map((fname) => (
                              <div
                                key={fname}
                                className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-sunken/60 border border-line"
                              >
                                <code className="font-mono text-[14px] text-fg truncate">{fname}</code>
                                <div className="flex items-center gap-1 shrink-0">
                                  <Button size="xs" variant="ghost" icon={Eye} onClick={() => openDiff(b.id, fname)}>
                                    对比
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="secondary"
                                    icon={RotateCcw}
                                    onClick={() => handleRestoreFile(b, fname)}
                                  >
                                    恢复
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Panel>
            </div>
          ))}
        </div>
      )}

      {/* Snapshot Modal */}
      <Modal
        open={snapshotOpen}
        onClose={() => setSnapshotOpen(false)}
        size="sm"
        icon={Archive}
        title="创建完整配置快照"
        description="保存当前所有 Homepage 配置文件，手动快照不会因自动清理被移除。"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSnapshotOpen(false)}>
              取消
            </Button>
            <Button type="submit" form="backup-snapshot-form" variant="primary" loading={busy}>
              立即创建
            </Button>
          </>
        }
      >
        <form id="backup-snapshot-form" onSubmit={createSnapshot}>
          <Field label="备注（可选）" htmlFor="snapshot-note">
            <Input
              id="snapshot-note"
              maxLength={240}
              value={snapshotNote}
              onChange={(e) => setSnapshotNote(e.target.value)}
              placeholder="例如：升级 Homepage 前 / 调整布局前"
              autoFocus
            />
          </Field>
        </form>
      </Modal>

      {/* Policy Modal */}
      <Modal
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
        size="sm"
        icon={Settings2}
        title="自动备份保留策略"
        description="超过上限时自动清理最早的普通自动备份；手动快照和受保护备份始终保留。"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPolicyOpen(false)}>
              取消
            </Button>
            <Button type="submit" form="backup-policy-form" variant="primary" loading={busy}>
              保存上限
            </Button>
          </>
        }
      >
        <form id="backup-policy-form" onSubmit={savePolicy}>
          <Field label="保留组数上限（1–500）" htmlFor="policy-limit">
            <Input
              id="policy-limit"
              mono
              type="number"
              min={1}
              max={500}
              required
              value={limitVal}
              onChange={(e) => setLimitVal(Number(e.target.value))}
            />
          </Field>
        </form>
      </Modal>

      <DiffModal
        open={diffState.open}
        title={diffState.title}
        diff={diffState.diff}
        onClose={() => setDiffState((prev) => ({ ...prev, open: false }))}
      />
    </Page>
  );
}
