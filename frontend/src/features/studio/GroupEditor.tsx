import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { GroupLayout, StudioGroup, StudioState } from '@/types';
import { Button, cn, Field, IconPicker, Input, Select, Sheet, Switch, Textarea, useConfirm } from '@/ui';

export interface GroupEditorProps {
  open: boolean;
  studio: StudioState;
  editingGroup: StudioGroup | null;
  defaultTab?: string;
  defaultKind?: 'services' | 'bookmarks';
  onSaved: (next: StudioState, selectTab?: string) => void;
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

export function GroupEditor({
  open,
  studio,
  editingGroup,
  defaultTab = '',
  defaultKind = 'services',
  onSaved,
  onClose,
}: GroupEditorProps) {
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'services' | 'bookmarks'>('services');
  const [layout, setLayout] = useState<GroupLayout>(EMPTY_LAYOUT);
  const [saving, setSaving] = useState(false);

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
  }, [open, editingGroup, defaultTab, defaultKind, studio.tabs]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const next = editingGroup
        ? await apiFetch<StudioState>(`/studio/groups/${editingGroup.kind}/${editingGroup.index}`, {
            method: 'PUT',
            body: { revision: studio.revision, name: name.trim(), layout },
          })
        : await apiFetch<StudioState>('/studio/groups', {
            method: 'POST',
            body: { revision: studio.revision, kind, name: name.trim(), layout },
          });
      const nextTab = layout.tab.trim();
      const prevTab = editingGroup ? editingGroup.layout.tab.trim() : defaultTab.trim();
      const selectTab = !editingGroup || nextTab !== prevTab ? nextTab || '__common__' : undefined;
      onSaved(next, selectTab);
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
    const ok = await confirm({
      title: `删除分组「${editingGroup.name}」？`,
      message:
        editingGroup.items.length > 0
          ? `该分组下包含 ${editingGroup.items.length} 个条目，删除后会同步从首页配置移除（删除前会自动备份，可随时在备份中心恢复）。`
          : '该空分组将从首页配置移除。',
      confirmText: '确认删除',
      danger: true,
      requireText: editingGroup.items.length > 0 ? editingGroup.name : undefined,
    });
    if (!ok) return;
    setSaving(true);
    try {
      const next = await apiFetch<StudioState>(`/studio/groups/${editingGroup.kind}/${editingGroup.index}`, {
        method: 'DELETE',
        body: { revision: studio.revision },
      });
      onSaved(next);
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
    <Sheet
      open={open}
      onClose={onClose}
      width="sm"
      eyebrow={editingGroup ? `${editingGroup.kind}.yaml · settings.yaml` : 'settings.yaml'}
      title={editingGroup ? `分组设置 · ${editingGroup.name}` : '新建分组'}
      description="配置分组名称、所属标签页、列数及 Homepage 布局参数"
      footer={
        <div className="w-full flex items-center justify-between gap-2">
          <div>
            {editingGroup && editingGroup.kind !== 'layout' && (
              <Button variant="outline-danger" size="sm" icon={Trash2} disabled={saving} onClick={handleDelete}>
                删除分组
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              取消
            </Button>
            <Button type="submit" form="studio-group-form" variant="primary" loading={saving} disabled={!name.trim()}>
              {editingGroup ? '保存更改' : '创建分组'}
            </Button>
          </div>
        </div>
      }
    >
      <form id="studio-group-form" onSubmit={handleSave} className="space-y-4">
        <Field label="分组名称" required htmlFor="studio-group-name">
          <Input
            id="studio-group-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：影音媒体 / 基础设施"
            autoFocus
          />
        </Field>

        {!editingGroup && (
          <Field label="分组类型">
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
                  className={cn(
                    'p-3.5 rounded-xl border text-left cursor-pointer transition-colors',
                    kind === val
                      ? 'border-accent bg-accent-soft/70'
                      : 'border-line bg-sunken/30 hover:border-line-2 hover:bg-hover'
                  )}
                >
                  <div className="text-[14px] font-medium text-fg">{title}</div>
                  <div className="text-[12.5px] text-dim mt-0.5">{desc}</div>
                </button>
              ))}
            </div>
          </Field>
        )}

        <Field label="所属标签页（Tab）" hint="切换后会将该分组移动到对应导航标签下" htmlFor="studio-group-tab">
          <Select
            id="studio-group-tab"
            value={layout.tab}
            onChange={(e) => {
              const nextTab = e.target.value;
              const matched = studio.tabs.find((t) => t.name === nextTab);
              setLayout({
                ...layout,
                tab: nextTab,
                tabIcon: matched ? matched.icon || '' : '',
              });
            }}
          >
            <option value="">未归属标签（在所有标签页显示）</option>
            {studio.tabs.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
              </option>
            ))}
            {layout.tab && !studio.tabs.some((t) => t.name === layout.tab) && (
              <option value={layout.tab}>{layout.tab}</option>
            )}
          </Select>
        </Field>

        <Field label="分组图标（可选）">
          <IconPicker value={layout.icon} onChange={(v) => setLayout({ ...layout, icon: v })} fallbackName={name || 'G'} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="排列方式" htmlFor="studio-group-style">
            <Select
              id="studio-group-style"
              value={layout.style}
              onChange={(e) => {
                const nextStyle = e.target.value as GroupLayout['style'];
                setLayout({
                  ...layout,
                  style: nextStyle,
                  columns: nextStyle === 'column' ? null : layout.columns,
                });
              }}
              options={[
                { value: '', label: '跟随首页默认' },
                { value: 'row', label: '横排（row）' },
                { value: 'column', label: '纵排（column）' },
              ]}
            />
          </Field>

          <Field
            label="列数（1–12）"
            hint={layout.style === 'column' ? '纵排模式固定每行 1 列' : '设置后自动写入 style: row 并通过 custom.js 同步到 Homepage'}
            htmlFor="studio-group-cols"
          >
            <Input
              id="studio-group-cols"
              type="number"
              min={1}
              max={12}
              disabled={layout.style === 'column'}
              value={layout.style === 'column' ? '' : (layout.columns ?? '')}
              onChange={(e) => {
                const nextCols = e.target.value ? Number(e.target.value) : null;
                setLayout({
                  ...layout,
                  style: nextCols !== null && !layout.style ? 'row' : layout.style,
                  columns: nextCols,
                });
              }}
              placeholder={layout.style === 'column' ? '固定 1 列' : '留空跟随首页默认'}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-2 pt-1">
          {(
            [
              ['header', '显示分组标题', '关闭后隐藏标题栏'],
              ['useEqualHeights', '等高卡片', '同行服务卡片保持一致高度'],
              ['initiallyCollapsed', '默认折叠', '加载首页时默认折叠此组'],
              ['iconsOnly', '仅显示图标', '适合书签或极简布局'],
            ] as const
          ).map(([key, label, help]) => (
            <div key={key} className="px-3.5 py-2.5 rounded-xl border border-line bg-sunken/40">
              <Switch
                checked={Boolean(layout[key])}
                label={label}
                description={help}
                onChange={(next) => setLayout({ ...layout, [key]: next })}
              />
            </div>
          ))}
        </div>

        <details className="rounded-xl border border-line bg-sunken/30 p-3.5">
          <summary className="text-[12.5px] font-medium text-dim cursor-pointer select-none">
            高级布局 YAML 字段
          </summary>
          <Textarea
            mono
            className="mt-2.5"
            rows={4}
            value={layout.extra}
            onChange={(e) => setLayout({ ...layout, extra: e.target.value })}
            placeholder={'例如：\nfiveColumns: true'}
            spellCheck={false}
          />
        </details>
      </form>
    </Sheet>
  );
}
