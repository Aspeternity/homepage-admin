import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Download,
  Eye,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { BackupEntry } from '@/types';
import { DiffModal } from '@/components/DiffModal';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export function BackupsPage() {
  const { pushToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState('');
  const [fileFilter, setFileFilter] = useState('');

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
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    desc: string;
    action: () => Promise<void>;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<any>('/backups');
      setData(res);
      if (res.policy?.limit) setLimitVal(res.policy.limit);
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '加载备份列表失败。' });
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
      pushToast({ kind: 'success', message: !b.pinned ? '已设为受保护备份。' : '已取消保护。' });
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

  if (loading || !data) return <div className="h-56 card animate-pulse bg-surface-2" />;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">备份中心</h1>
          <p className="text-xs text-muted mt-0.5">
            {data.stats.count} 份备份 · 共 {data.stats.size_label} · {data.stats.protected} 份受保护 · 自动保留上限 {data.policy.limit} 组
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={handleUploadZip}
          />
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-3.5 h-3.5" />
            导入 ZIP
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setPolicyOpen(true)}>
            <Settings2 className="w-3.5 h-3.5" />
            保留策略
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setSnapshotOpen(true)}>
            <Plus className="w-4 h-4" />
            创建完整快照
          </button>
        </div>
      </header>

      <div className="card p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            className="input pl-8 h-8 text-xs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索备份备注、ID、操作来源或文件名…"
          />
        </div>
        <select
          className="select w-36 h-8 text-xs"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
        >
          <option value="">全部类型</option>
          <option value="auto">自动备份</option>
          <option value="manual">手动快照</option>
          <option value="pre_restore">恢复前保护</option>
        </select>
        <select
          className="select w-40 h-8 text-xs"
          value={fileFilter}
          onChange={(e) => setFileFilter(e.target.value)}
        >
          <option value="">全部文件</option>
          {(data.allowed_files || []).map((f: string) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>

      {backups.length === 0 ? (
        <div className="card p-12 text-center border-dashed space-y-2">
          <Archive className="w-8 h-8 text-muted mx-auto" />
          <p className="text-sm font-medium text-ink">没有匹配的备份记录</p>
        </div>
      ) : (
        <div className="space-y-3">
          {backups.map((b) => (
            <section key={b.id} className="card p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`badge ${b.kind === 'manual' ? 'badge-accent' : ''}`}>
                      {b.kind_label}
                    </span>
                    {b.pinned && <span className="badge badge-warn">已保护</span>}
                    <code className="text-xs text-muted">{b.id}</code>
                  </div>
                  <div className="text-sm font-medium text-ink">
                    {new Date(b.created_at).toLocaleString()}
                    {b.note && <span className="ml-2 text-accent font-normal">— {b.note}</span>}
                  </div>
                  <div className="text-xs text-muted flex flex-wrap gap-3">
                    <span>{b.files.length} 个文件</span>
                    <span>{b.size_label}</span>
                    {b.actor && <span>操作者：{b.actor}</span>}
                    {b.action && <span>来源：{b.action}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <a
                    href={`/api/v1/backups/${encodeURIComponent(b.id)}/download`}
                    className="btn btn-sm btn-secondary"
                  >
                    <Download className="w-3.5 h-3.5" />
                    导出 ZIP
                  </a>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => togglePin(b)}
                  >
                    {b.pinned ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {b.pinned ? '取消保护' : '保护'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: `恢复快照 ${b.id}？`,
                        desc: `将恢复该快照中的 ${b.files.length} 个配置文件，恢复前会自动创建一个受保护的当前配置快照。`,
                        action: async () => {
                          const res = await apiFetch<any>(`/backups/${encodeURIComponent(b.id)}/restore`, {
                            method: 'POST',
                            body: {},
                          });
                          setData(res);
                          pushToast({ kind: 'success', message: res.message || '快照恢复成功。' });
                        },
                      })
                    }
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    恢复全部
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline"
                    disabled={b.pinned}
                    title={b.pinned ? '请先取消保护再删除' : '删除此备份'}
                    onClick={() =>
                      setConfirmState({
                        open: true,
                        title: `删除备份 ${b.id}？`,
                        desc: '删除后无法再从该版本恢复。',
                        action: async () => {
                          setData(
                            await apiFetch<any>(`/backups/${encodeURIComponent(b.id)}`, {
                              method: 'DELETE',
                            })
                          );
                          pushToast({ kind: 'success', message: `备份 ${b.id} 已删除。` });
                        },
                      })
                    }
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <details className="pt-2 border-t border-line">
                <summary className="text-xs font-medium text-accent cursor-pointer select-none">
                  查看与单独恢复文件（{b.files.length}）
                </summary>
                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {b.files.map((fname) => (
                    <div
                      key={fname}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface-2/50 border border-line"
                    >
                      <code className="text-xs text-ink">{fname}</code>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => openDiff(b.id, fname)}
                        >
                          <Eye className="w-3 h-3" />
                          对比
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              title: `恢复单文件 ${fname}？`,
                              desc: `将使用备份 ${b.id} 中的 ${fname} 覆盖当前文件（覆盖前自动备份）。`,
                              action: async () => {
                                const res = await apiFetch<any>(
                                  `/backups/${encodeURIComponent(b.id)}/restore`,
                                  { method: 'POST', body: { filename: fname } }
                                );
                                setData(res);
                                pushToast({ kind: 'success', message: res.message || `已恢复 ${fname}。` });
                              },
                            })
                          }
                        >
                          恢复
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            </section>
          ))}
        </div>
      )}

      {/* Snapshot Modal */}
      {snapshotOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/55" onMouseDown={(e) => e.target === e.currentTarget && setSnapshotOpen(false)} />
          <form onSubmit={createSnapshot} className="relative z-10 w-full max-w-md card p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-semibold text-ink">创建完整配置快照</h3>
            <p className="text-xs text-muted">保存当前所有 Homepage 配置文件，手动快照不会因自动清理被移除。</p>
            <label className="block space-y-1.5">
              <span className="text-xs text-muted">备注（可选）</span>
              <input
                className="input"
                maxLength={240}
                value={snapshotNote}
                onChange={(e) => setSnapshotNote(e.target.value)}
                placeholder="例如：升级 Homepage 前 / 调整布局前"
                autoFocus
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => setSnapshotOpen(false)}>取消</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>立即创建</button>
            </div>
          </form>
        </div>
      )}

      {/* Policy Modal */}
      {policyOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/55" onMouseDown={(e) => e.target === e.currentTarget && setPolicyOpen(false)} />
          <form onSubmit={savePolicy} className="relative z-10 w-full max-w-md card p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-semibold text-ink">自动备份保留策略</h3>
            <p className="text-xs text-muted">超过上限时自动清理最早的普通自动备份；手动快照和受保护备份始终保留。</p>
            <label className="block space-y-1.5">
              <span className="text-xs text-muted">保留组数上限（1–500）</span>
              <input
                className="input"
                type="number"
                min={1}
                max={500}
                required
                value={limitVal}
                onChange={(e) => setLimitVal(Number(e.target.value))}
              />
            </label>
            <div className="flex items-center justify-between pt-2 border-t border-line">
              <button
                type="button"
                className="btn btn-sm btn-danger-outline"
                onClick={() => {
                  setPolicyOpen(false);
                  setConfirmState({
                    open: true,
                    title: '清理全部未保护备份？',
                    desc: '将删除所有未设为“已保护”的备份记录，受保护备份会保留。',
                    action: async () => {
                      const res = await apiFetch<any>('/backups', { method: 'DELETE' });
                      setData(res);
                      pushToast({ kind: 'success', message: `已清理 ${res.deleted_count} 份未保护备份。` });
                    },
                  });
                }}
              >
                清理未保护备份
              </button>
              <div className="flex gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setPolicyOpen(false)}>取消</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>保存上限</button>
              </div>
            </div>
          </form>
        </div>
      )}

      <DiffModal
        open={diffState.open}
        title={diffState.title}
        diff={diffState.diff}
        onClose={() => setDiffState((prev) => ({ ...prev, open: false }))}
      />

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          description={confirmState.desc}
          loading={busy}
          onConfirm={async () => {
            setBusy(true);
            try {
              await confirmState.action();
              setConfirmState(null);
            } catch (err: any) {
              pushToast({ kind: 'error', message: err?.message || '操作失败。' });
            } finally {
              setBusy(false);
            }
          }}
          onClose={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
