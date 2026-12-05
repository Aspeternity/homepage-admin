import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bookmark,
  BookOpen,
  Bot,
  Brain,
  Cloud,
  Code2,
  Compass,
  Cpu,
  Database,
  Download,
  Film,
  Folder,
  Gamepad2,
  Globe,
  Home,
  Image,
  LayoutGrid,
  Mail,
  MessageSquare,
  Music,
  Server,
  Shield,
  Sparkles,
  Star,
  Terminal,
  Trash2,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { StudioState, StudioTab } from '@/types';
import { Button, Callout, cn, Field, Input, Modal, Select, Switch, useConfirm } from '@/ui';

export const TAB_ICON_COMPONENTS: Record<string, React.ComponentType<{ className?: string }>> = {
  home: Home,
  grid: LayoutGrid,
  star: Star,
  sparkles: Sparkles,
  bot: Bot,
  brain: Brain,
  server: Server,
  cpu: Cpu,
  database: Database,
  cloud: Cloud,
  wifi: Wifi,
  shield: Shield,
  activity: Activity,
  terminal: Terminal,
  code: Code2,
  wrench: Wrench,
  folder: Folder,
  download: Download,
  globe: Globe,
  film: Film,
  music: Music,
  image: Image,
  book: BookOpen,
  gamepad: Gamepad2,
  mail: Mail,
  chat: MessageSquare,
  bookmark: Bookmark,
  compass: Compass,
  zap: Zap,
};

export function TabNavIcon({ icon, className = 'size-4' }: { icon?: string; className?: string }) {
  if (!icon) return null;
  const Comp = TAB_ICON_COMPONENTS[icon];
  if (!Comp) return null;
  return <Comp className={className} />;
}

export interface TabEditorProps {
  open: boolean;
  studio: StudioState;
  editingTab: StudioTab | null;
  onSaved: (next: StudioState, selectTab?: string) => void;
  onClose: () => void;
}

export function TabEditor({ open, studio, editingTab, onSaved, onClose }: TabEditorProps) {
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [createInitialGroup, setCreateInitialGroup] = useState(false);
  const [initialGroupName, setInitialGroupName] = useState('');
  const [initialGroupKind, setInitialGroupKind] = useState<'services' | 'bookmarks'>('services');
  const [initialColumns, setInitialColumns] = useState(4);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTab) {
      setName(editingTab.name);
      setIcon(editingTab.icon || '');
      setCreateInitialGroup(false);
    } else {
      setName('');
      setIcon('');
      setCreateInitialGroup(false);
      setInitialGroupName('');
      setInitialGroupKind('services');
      setInitialColumns(4);
    }
  }, [open, editingTab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      if (!editingTab) {
        const next = await apiFetch<StudioState & { created_tab?: string; is_empty?: boolean }>('/studio/tabs', {
          method: 'POST',
          body: {
            revision: studio.revision,
            action: 'create',
            tab: trimmed,
            icon,
            create_initial_group: createInitialGroup,
            initial_group_name: createInitialGroup ? initialGroupName.trim() : '',
            initial_group_kind: initialGroupKind,
            initial_columns: initialColumns,
          },
        });
        onSaved(next, next.created_tab || trimmed);
        pushToast({
          kind: 'success',
          message: next.is_empty
            ? `已创建空标签「${trimmed}」，添加或拖入首个分组后将显示在 Homepage 导航栏。`
            : `已创建标签「${trimmed}」及初始分组，Homepage 将同步显示该标签。`,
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
    const isEmpty = editingTab.group_count === 0;
    const ok = await confirm({
      title: isEmpty
        ? `删除空标签「${editingTab.name}」？`
        : deleteGroups
          ? `删除标签「${editingTab.name}」及分组？`
          : `移除标签「${editingTab.name}」？`,
      message: isEmpty
        ? '该标签下暂无分组，删除后不会影响任何已有分组和卡片。'
        : deleteGroups
          ? `将同时删除该标签下的 ${editingTab.group_count} 个分组及全部卡片（删除前会自动备份，可随时在备份中心恢复）。`
          : `将移除该标签，其下的 ${editingTab.group_count} 个分组会保留至「未归属标签」。`,
      confirmText: isEmpty || deleteGroups ? '确认删除' : '确认移除',
      danger: isEmpty || deleteGroups,
      requireText: deleteGroups && editingTab.group_count > 0 ? editingTab.name : undefined,
    });
    if (!ok) return;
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
        message: isEmpty
          ? `已删除空标签「${editingTab.name}」。`
          : deleteGroups
            ? `已删除标签「${editingTab.name}」及其包含的分组。`
            : `已移除标签「${editingTab.name}」，原有分组已保留至未归属标签。`,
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
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={editingTab ? `编辑标签 · ${editingTab.name}` : '新建 Homepage 标签页'}
      description={
        editingTab
          ? '修改标签名称与图标，同步更新 Homepage 顶部/底部标签栏'
          : '支持直接创建空标签；添加或拖入首个分组后将自动写入 settings.yaml 并在 Homepage 显示'
      }
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {editingTab && editingTab.group_count === 0 && (
              <Button
                size="sm"
                variant="outline-danger"
                icon={Trash2}
                disabled={saving}
                onClick={() => handleDeleteTab(false)}
              >
                删除空标签
              </Button>
            )}
            {editingTab && editingTab.group_count > 0 && (
              <>
                <Button size="sm" variant="secondary" disabled={saving} onClick={() => handleDeleteTab(false)}>
                  移除标签（保留分组）
                </Button>
                <Button
                  size="sm"
                  variant="outline-danger"
                  icon={Trash2}
                  disabled={saving}
                  onClick={() => handleDeleteTab(true)}
                >
                  删除标签和分组
                </Button>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              取消
            </Button>
            <Button type="submit" form="studio-tab-form" variant="primary" loading={saving} disabled={!name.trim()}>
              {editingTab ? '保存修改' : '创建标签'}
            </Button>
          </div>
        </div>
      }
    >
      <form id="studio-tab-form" onSubmit={handleSubmit} className="space-y-4">
        <Field label="标签名称" required htmlFor="studio-tab-name">
          <Input
            id="studio-tab-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：AI、本地服务、影音媒体、开发工具"
            autoFocus
            required
          />
        </Field>

        <Field label="标签图标" hint="共 29 个内置图标，同步写入 custom.css / custom.js，Homepage 首屏即时显示">
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={() => setIcon('')}
              className={cn(
                'h-9 px-2.5 rounded-xl border text-[13px] font-medium cursor-pointer transition-colors',
                icon === ''
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-sunken/50 text-dim hover:text-fg hover:border-line-2'
              )}
            >
              无图标
            </button>
            {Object.entries(studio.navigation_icons).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setIcon(key)}
                className={cn(
                  'h-9 px-2.5 rounded-xl border text-[13px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors min-w-0',
                  icon === key
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line bg-sunken/50 text-dim hover:text-fg hover:border-line-2'
                )}
              >
                <TabNavIcon icon={key} className="size-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </Field>

        {!editingTab && (
          <div className="rounded-xl bg-sunken/55 border border-line p-4 space-y-3.5">
            <Switch
              id="studio-tab-create-init-group"
              checked={createInitialGroup}
              onChange={setCreateInitialGroup}
              label="同时创建一个初始分组（可选）"
              description="默认仅创建空标签，稍后可随时在标签内新建或拖入分组；添加首个分组后才会写入 settings.yaml 并在 Homepage 显示"
            />
            {createInitialGroup && (
              <div className="pt-3 border-t border-line/80 space-y-3">
                <Field label="初始分组名称" hint="留空则与标签同名" htmlFor="studio-tab-init-group">
                  <Input
                    id="studio-tab-init-group"
                    value={initialGroupName}
                    onChange={(e) => setInitialGroupName(e.target.value)}
                    placeholder={name.trim() ? `默认：${name.trim()}` : '例如：大模型工具'}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="初始分组类型" htmlFor="studio-tab-init-kind">
                    <Select
                      id="studio-tab-init-kind"
                      value={initialGroupKind}
                      onChange={(e) => setInitialGroupKind(e.target.value as 'services' | 'bookmarks')}
                      options={[
                        { value: 'services', label: '服务分组 (services.yaml)' },
                        { value: 'bookmarks', label: '书签分组 (bookmarks.yaml)' },
                      ]}
                    />
                  </Field>
                  <Field label="每行卡片列数" htmlFor="studio-tab-init-cols">
                    <Select
                      id="studio-tab-init-cols"
                      value={String(initialColumns)}
                      onChange={(e) => setInitialColumns(Number(e.target.value))}
                      options={[2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} 列` }))}
                    />
                  </Field>
                </div>
              </div>
            )}
          </div>
        )}

        {editingTab && editingTab.group_count === 0 && (
          <Callout tone="info">
            当前标签暂无分组，暂未写入 settings.yaml。新建或拖入至少一个分组后，Homepage 导航栏将自动显示该标签。
          </Callout>
        )}
      </form>
    </Modal>
  );
}
