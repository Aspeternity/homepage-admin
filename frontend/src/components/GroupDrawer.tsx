import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { GroupLayout, StudioGroup, StudioState } from '@/types';
import { SlideOver } from '@/components/SlideOver';
import { IconPicker } from '@/components/IconPicker';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Switch } from '@/components/Switch';

interface GroupDrawerProps {
  open: boolean;
  studio: StudioState;
  editingGroup: StudioGroup | null;
  defaultTab?: string;
  defaultKind?: 'services' | 'bookmarks';
  onSaved: (next: StudioState) => void;
  onClose: () => void;
}

const EMPTY_LAYOUT: GroupLayout = {
  tab: '',
  tabIcon: '',
  style: '',
  columns: null,
  header: true,
  useEqualHeights: false,
  initiallyCollapsed: false,
  icon: '',
  iconsOnly: false,
  useGroupColumns: false,
  extra: '',
};

export function GroupDrawer({
  open,
  studio,
  editingGroup,
  defaultTab = '',
  defaultKind = 'services',
  onSaved,
  onClose,
}: GroupDrawerProps) {
  const { pushToast } = useToast();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'services' | 'bookmarks'>('services');
  const [layout, setLayout] = useState<GroupLayout>(EMPTY_LAYOUT);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingGroup) {
      setName(editingGroup.name);
      setKind(editingGroup.kind === 'bookmarks' ? 'bookmarks' : 'services');
      setLayout({ ...EMPTY_LAYOUT, ...editingGroup.layout });
    } else {
      const matchedTab = studio.tabs.find((t) => t.name === defaultTab);
      setName('');
      setKind(defaultKind);
      setLayout({
        ...EMPTY_LAYOUT,
        tab: defaultTab,
        tabIcon: matchedTab?.icon || '',
        style: 'row',
        columns: 4,
      });
    }
    setConfirmDelete(false);
  }, [open, editingGroup, defaultTab, defaultKind, studio.tabs]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const next = editingGroup
        ? await apiFetch<StudioState>(
            `/studio/groups/${editingGroup.kind}/${editingGroup.index}`,
            {
              method: 'PUT',
              body: { revision: studio.revision, name: name.trim(), layout },
            }
          )
        : await apiFetch<StudioState>('/studio/groups', {
            method: 'POST',
            body: { revision: studio.revision, kind, name: name.trim(), layout },
          });
      onSaved(next);
      pushToast({
        kind: 'success',
        message: editingGroup ? `分组「${name.trim()}」已更新。` : `已创建分组「${name.trim()}」。`,
        undoBackupId: next.backup_id,
        onUndoSuccess: async () => onSaved(await apiFetch<StudioState>('/studio')),
      });
      onClose();
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存分组失败。' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingGroup) return;
    setSaving(true);
    try {
      const next = await apiFetch<StudioState>(
        `/studio/groups/${editingGroup.kind}/${editingGroup.index}`,
        {
          method: 'DELETE',
          body: { revision: studio.revision },
        }
      );
      onSaved(next);
      setConfirmDelete(false);
      onClose();
      pushToast({
        kind: 'success',
        message: `已删除分组「${editingGroup.name}」。`,
        undoBackupId: next.backup_id,
        onUndoSuccess: async () => onSaved(await apiFetch<StudioState>('/studio')),
      });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '删除分组失败。' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SlideOver
        open={open}
        title={editingGroup ? `分组设置 · ${editingGroup.name}` : '新建分组'}
        subtitle="配置分组名称、所属标签页、列数及 Homepage 布局参数"
        onClose={onClose}
        widthClass="max-w-lg"
        footer={
          <>
            <div>
              {editingGroup && editingGroup.kind !== 'layout' && (
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={() => setConfirmDelete(true)}
                  disabled={saving}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  删除分组
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                取消
              </button>
              <button
                type="submit"
                form="studio-group-form"
                className="btn btn-primary"
                disabled={saving || !name.trim()}
              >
                {saving ? '保存中…' : editingGroup ? '保存更改' : '创建分组'}
              </button>
            </div>
          </>
        }
      >
        <form id="studio-group-form" onSubmit={handleSave} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">分组名称 *</span>
            <input
              className="input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：影音媒体 / 基础设施"
              autoFocus
            />
          </label>

          {!editingGroup && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted">分组类型</span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['services', '服务分组', 'services.yaml，支持 Widget 与监控'],
                    ['bookmarks', '书签分组', 'bookmarks.yaml，轻量快捷入口'],
                  ] as const
                ).map(([val, title, desc]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setKind(val)}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      kind === val
                        ? 'border-accent bg-accent-soft'
                        : 'border-line hover:bg-surface-2'
                    }`}
                  >
                    <div className="text-sm font-medium text-ink">{title}</div>
                    <div className="text-[11px] text-muted mt-0.5">{desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">所属标签页（Tab）</span>
              <input
                className="input"
                list="studio-tab-suggestions"
                value={layout.tab}
                onChange={(e) => setLayout({ ...layout, tab: e.target.value })}
                placeholder="留空则在所有标签显示"
              />
              <datalist id="studio-tab-suggestions">
                {studio.tabs.map((t) => (
                  <option key={t.name} value={t.name} />
                ))}
              </datalist>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">标签图标（注入 custom.js）</span>
              <select
                className="select"
                value={layout.tabIcon}
                disabled={!layout.tab.trim()}
                onChange={(e) => setLayout({ ...layout, tabIcon: e.target.value })}
              >
                <option value="">默认 / 继承同标签</option>
                {Object.entries(studio.navigation_icons).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label} ({k})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted">分组图标（可选）</span>
            <IconPicker
              value={layout.icon}
              onChange={(v) => setLayout({ ...layout, icon: v })}
              fallbackName={name || 'G'}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">排列方式</span>
              <select
                className="select"
                value={layout.style}
                onChange={(e) => setLayout({ ...layout, style: e.target.value as GroupLayout['style'] })}
              >
                <option value="">跟随首页默认</option>
                <option value="row">横排（row）</option>
                <option value="column">纵排（column）</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">列数（1–12）</span>
              <input
                className="input"
                type="number"
                min={1}
                max={12}
                value={layout.columns ?? ''}
                onChange={(e) =>
                  setLayout({
                    ...layout,
                    columns: e.target.value ? Number(e.target.value) : null,
                  })
                }
                placeholder="自动"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {(
              [
                ['header', '显示分组标题', '关闭后隐藏标题栏'],
                ['useEqualHeights', '等高卡片', '同行服务卡片保持一致高度'],
                ['initiallyCollapsed', '默认折叠', '加载首页时默认折叠此组'],
                ['iconsOnly', '仅显示图标', '适合书签或极简布局'],
                ['useGroupColumns', '强制应用此组列数', '通过 custom.js 精确应用列数'],
              ] as const
            ).map(([key, label, help]) => (
              <div
                key={key}
                className="p-3 rounded-xl border border-line bg-surface-2/40 hover:border-line-strong transition-colors"
              >
                <Switch
                  checked={Boolean(layout[key])}
                  label={label}
                  description={help}
                  onChange={(next) => setLayout({ ...layout, [key]: next })}
                />
              </div>
            ))}
          </div>

          <details className="card p-3">
            <summary className="text-xs font-medium text-muted cursor-pointer select-none">
              高级布局 YAML 字段
            </summary>
            <textarea
              className="textarea font-mono text-xs mt-2.5"
              rows={4}
              value={layout.extra}
              onChange={(e) => setLayout({ ...layout, extra: e.target.value })}
              placeholder="例如：&#10;fiveColumns: true"
              spellCheck={false}
            />
          </details>
        </form>
      </SlideOver>

      <ConfirmDialog
        open={confirmDelete}
        title={`删除分组「${editingGroup?.name || ''}」？`}
        description={
          editingGroup && editingGroup.items.length > 0
            ? `该分组下包含 ${editingGroup.items.length} 个条目，删除后会同步从首页配置移除（删除后可通过通知栏一键撤销）。`
            : '该空分组将从首页配置移除。'
        }
        confirmLabel="确认删除"
        requireText={editingGroup && editingGroup.items.length > 0 ? editingGroup.name : undefined}
        loading={saving}
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  );
}
