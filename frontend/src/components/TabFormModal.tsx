import React, { useEffect, useState } from 'react';
import {
  Activity,
  Globe,
  Home,
  LayoutGrid,
  Mail,
  MessageSquare,
  Server,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { StudioState, StudioTab } from '@/types';

export const TAB_ICON_COMPONENTS: Record<string, React.ComponentType<{ className?: string }>> = {
  grid: LayoutGrid,
  server: Server,
  mail: Mail,
  chat: MessageSquare,
  activity: Activity,
  globe: Globe,
  home: Home,
  star: Star,
};

export function TabNavIcon({ icon, className = 'w-4 h-4' }: { icon?: string; className?: string }) {
  if (!icon) return null;
  const Comp = TAB_ICON_COMPONENTS[icon];
  if (!Comp) return null;
  return <Comp className={className} />;
}

interface TabFormModalProps {
  open: boolean;
  studio: StudioState;
  editingTab: StudioTab | null;
  onSaved: (next: StudioState, selectTab?: string) => void;
  onClose: () => void;
}

export function TabFormModal({ open, studio, editingTab, onSaved, onClose }: TabFormModalProps) {
  const { pushToast } = useToast();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [initialGroupName, setInitialGroupName] = useState('');
  const [initialGroupKind, setInitialGroupKind] = useState<'services' | 'bookmarks'>('services');
  const [initialColumns, setInitialColumns] = useState(4);
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<null | 'detach' | 'remove'>(null);

  useEffect(() => {
    if (!open) return;
    if (editingTab) {
      setName(editingTab.name);
      setIcon(editingTab.icon || '');
    } else {
      setName('');
      setIcon('server');
      setInitialGroupName('');
      setInitialGroupKind('services');
      setInitialColumns(4);
    }
    setDeleteConfirm(null);
  }, [open, editingTab]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      if (!editingTab) {
        const next = await apiFetch<StudioState & { created_tab?: string }>('/studio/tabs', {
          method: 'POST',
          body: {
            revision: studio.revision,
            action: 'create',
            tab: trimmed,
            icon,
            initial_group_name: initialGroupName.trim(),
            initial_group_kind: initialGroupKind,
            initial_columns: initialColumns,
          },
        });
        onSaved(next, next.created_tab || trimmed);
        pushToast({
          kind: 'success',
          message: `已创建标签「${trimmed}」，Homepage 将同步显示该标签。`,
          undoBackupId: next.backup_id,
          onUndoSuccess: async () => onSaved(await apiFetch<StudioState>('/studio')),
        });
        onClose();
      } else {
        let current = studio;
        let lastBackupId: string | null | undefined;
        let finalTabName = editingTab.name;
        if (trimmed !== editingTab.name) {
          const renamed = await apiFetch<StudioState>('/studio/tabs', {
            method: 'POST',
            body: {
              revision: current.revision,
              action: 'rename',
              tab: editingTab.name,
              new_name: trimmed,
            },
          });
          current = renamed;
          lastBackupId = renamed.backup_id;
          finalTabName = trimmed;
        }
        if (icon !== (editingTab.icon || '')) {
          const iconUpdated = await apiFetch<StudioState>('/studio/tabs', {
            method: 'POST',
            body: {
              revision: current.revision,
              action: 'icon',
              tab: finalTabName,
              icon,
            },
          });
          current = iconUpdated;
          lastBackupId = iconUpdated.backup_id;
        }
        onSaved(current, finalTabName);
        pushToast({
          kind: 'success',
          message: `标签「${finalTabName}」已更新。`,
          undoBackupId: lastBackupId,
          onUndoSuccess: async () => onSaved(await apiFetch<StudioState>('/studio')),
        });
        onClose();
      }
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存标签失败。' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTab = async (deleteGroups: boolean) => {
    if (!editingTab) return;
    setSaving(true);
    try {
      const next = await apiFetch<StudioState>('/studio/tabs', {
        method: 'POST',
        body: {
          revision: studio.revision,
          action: 'delete',
          tab: editingTab.name,
          delete_groups: deleteGroups,
        },
      });
      const fallbackTab = next.tabs[0]?.name || '*';
      onSaved(next, fallbackTab);
      pushToast({
        kind: 'success',
        message: deleteGroups
          ? `已删除标签「${editingTab.name}」及其包含的分组。`
          : `已移除标签「${editingTab.name}」，原有分组已保留至公共分组。`,
        undoBackupId: next.backup_id,
        onUndoSuccess: async () => onSaved(await apiFetch<StudioState>('/studio')),
      });
      onClose();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除标签失败。' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingTab ? `编辑标签 ${editingTab.name}` : '新建标签'}
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs anim-fade"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      />
      <div className="relative z-10 w-full max-w-xl glass-panel rounded-2xl overflow-hidden anim-scale">
        <header className="px-6 py-4 border-b border-line flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-ink">
              {editingTab ? `编辑标签 · ${editingTab.name}` : '新建 Homepage 标签页'}
            </h3>
            <p className="text-sm text-muted mt-0.5">
              {editingTab
                ? '修改标签名称与图标，同步更新 Homepage 顶部/底部标签栏'
                : '创建标签后会同步写入 settings.yaml 与初始分组，Homepage 立即显示该标签'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-muted hover:text-ink hover:bg-surface-2"
            aria-label="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-semibold text-ink mb-2">标签名称 *</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：本地服务、邮箱与 AI、PT网站、运行状态"
              autoFocus
              required
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-ink mb-2">标签图标</label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => setIcon('')}
                className={`px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                  icon === ''
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line bg-surface-2/60 text-muted hover:text-ink hover:border-line-strong'
                }`}
              >
                无图标
              </button>
              {Object.entries(studio.navigation_icons).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setIcon(key)}
                  className={`px-3 py-2.5 rounded-xl border text-sm font-medium flex items-center justify-center gap-1.5 transition-all ${
                    icon === key
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface-2/60 text-muted hover:text-ink hover:border-line-strong'
                  }`}
                >
                  <TabNavIcon icon={key} className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {!editingTab && (
            <div className="rounded-xl bg-surface-2/60 border border-line p-4 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">
                  首个默认分组名称 <span className="text-muted font-normal">（留空则与标签同名）</span>
                </label>
                <input
                  className="input"
                  value={initialGroupName}
                  onChange={(e) => setInitialGroupName(e.target.value)}
                  placeholder={name.trim() ? `默认：${name.trim()}` : '例如：影音与下载'}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">初始分组类型</label>
                  <select
                    className="select"
                    value={initialGroupKind}
                    onChange={(e) => setInitialGroupKind(e.target.value as 'services' | 'bookmarks')}
                  >
                    <option value="services">服务分组 (services.yaml)</option>
                    <option value="bookmarks">书签分组 (bookmarks.yaml)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">每行卡片列数</label>
                  <select
                    className="select"
                    value={initialColumns}
                    onChange={(e) => setInitialColumns(Number(e.target.value))}
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} 列
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {editingTab && deleteConfirm && (
            <div className="rounded-xl border border-danger/40 bg-danger/5 p-4 space-y-3">
              <p className="text-sm font-medium text-ink">
                {deleteConfirm === 'remove'
                  ? `确认删除标签「${editingTab.name}」以及它下面的 ${editingTab.group_count} 个分组和全部卡片吗？`
                  : `确认移除标签「${editingTab.name}」吗？它下面的 ${editingTab.group_count} 个分组将移到「公共分组」保留。`}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => setDeleteConfirm(null)}
                  disabled={saving}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => handleDeleteTab(deleteConfirm === 'remove')}
                  disabled={saving}
                >
                  {saving ? '处理中…' : '确认执行'}
                </button>
              </div>
            </div>
          )}

          <footer className="pt-3 border-t border-line flex flex-wrap items-center justify-between gap-3">
            <div>
              {editingTab && !deleteConfirm && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => setDeleteConfirm('detach')}
                    disabled={saving}
                  >
                    移除标签（保留分组）
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline"
                    onClick={() => setDeleteConfirm('remove')}
                    disabled={saving}
                  >
                    <Trash2 className="w-4 h-4" />
                    删除标签和分组
                  </button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving || !name.trim()}>
                {saving ? '保存中…' : editingTab ? '保存修改' : '创建标签'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
