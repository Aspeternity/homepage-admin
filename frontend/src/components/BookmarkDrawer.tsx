import React, { useEffect, useState } from 'react';
import { Eye, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { BookmarkItem, BookmarkLink, StudioGroup, StudioState } from '@/types';
import { SlideOver } from '@/components/SlideOver';
import { IconPicker } from '@/components/IconPicker';
import { DiffModal } from '@/components/DiffModal';

interface BookmarkDrawerProps {
  open: boolean;
  studio: StudioState;
  groupIndex: number;
  editingItem: BookmarkItem | null;
  onSaved: (next: StudioState) => void;
  onClose: () => void;
}

export function BookmarkDrawer({
  open,
  studio,
  groupIndex,
  editingItem,
  onSaved,
  onClose,
}: BookmarkDrawerProps) {
  const { pushToast } = useToast();
  const bookmarkGroups = studio.groups.filter((g) => g.kind === 'bookmarks') as StudioGroup[];

  const [targetGroup, setTargetGroup] = useState(groupIndex);
  const [name, setName] = useState('');
  const [href, setHref] = useState('');
  const [abbr, setAbbr] = useState('');
  const [icon, setIcon] = useState('');
  const [description, setDescription] = useState('');
  const [extraLinks, setExtraLinks] = useState<BookmarkLink[]>([]);
  const [extra, setExtra] = useState('');
  const [saving, setSaving] = useState(false);
  const [diffModal, setDiffModal] = useState<{ open: boolean; diff: string; changed: boolean }>({
    open: false,
    diff: '',
    changed: false,
  });

  useEffect(() => {
    if (!open) return;
    setTargetGroup(groupIndex);
    if (editingItem) {
      setName(editingItem.name);
      setHref(editingItem.href);
      setAbbr(editingItem.abbr);
      setIcon(editingItem.icon);
      setDescription(editingItem.description);
      setExtraLinks(editingItem.extra_links || []);
      setExtra(editingItem.extra || '');
    } else {
      setName('');
      setHref('');
      setAbbr('');
      setIcon('');
      setDescription('');
      setExtraLinks([]);
      setExtra('');
    }
  }, [open, groupIndex, editingItem]);

  const buildBody = (dryRun: boolean) => ({
    revision: studio.revision,
    group_index: targetGroup,
    name: name.trim(),
    href: href.trim(),
    abbr: abbr.trim(),
    icon: icon.trim(),
    description: description.trim(),
    extra_links: extraLinks,
    extra,
    dry_run: dryRun,
  });

  const submit = async (dryRun: boolean) => {
    setSaving(true);
    try {
      const url = editingItem
        ? `/studio/bookmarks/${groupIndex}/${editingItem.index}`
        : '/studio/bookmarks';
      const method = editingItem ? 'PUT' : 'POST';
      const res = await apiFetch<any>(url, { method, body: buildBody(dryRun) });
      if (dryRun) {
        setDiffModal({ open: true, diff: res.diff, changed: res.changed });
      } else {
        setDiffModal({ open: false, diff: '', changed: false });
        onSaved(res as StudioState);
        pushToast({
          kind: 'success',
          message: editingItem ? `书签「${name.trim()}」已更新。` : `已添加书签「${name.trim()}」。`,
          undoBackupId: res.backup_id,
          onUndoSuccess: async () => onSaved(await apiFetch<StudioState>('/studio')),
        });
        onClose();
      }
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '保存书签失败。' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SlideOver
        open={open}
        title={editingItem ? `编辑书签 · ${editingItem.name}` : '新增书签'}
        subtitle="支持图标选择与多链接书签"
        onClose={onClose}
        widthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving || !name.trim() || !href.trim()}
              onClick={() => submit(true)}
            >
              <Eye className="w-3.5 h-3.5" />
              预览 Diff
            </button>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                取消
              </button>
              <button
                type="submit"
                form="studio-bookmark-form"
                className="btn btn-primary"
                disabled={saving || !name.trim() || !href.trim()}
              >
                {saving ? '保存中…' : '保存书签'}
              </button>
            </div>
          </>
        }
      >
        <form
          id="studio-bookmark-form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">书签名称 *</span>
              <input
                className="input"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="GitHub"
                autoFocus
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">所属分组</span>
              <select
                className="select"
                value={targetGroup}
                onChange={(e) => setTargetGroup(Number(e.target.value))}
              >
                {bookmarkGroups.map((g) => (
                  <option key={g.id} value={g.index}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">访问地址 *</span>
            <input
              className="input"
              required
              value={href}
              onChange={(e) => setHref(e.target.value)}
              placeholder="https://github.com"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-muted">缩写（无图标时显示）</span>
              <input
                className="input"
                maxLength={8}
                value={abbr}
                onChange={(e) => setAbbr(e.target.value)}
                placeholder="GH"
              />
            </label>
            <div className="sm:col-span-2 space-y-1.5">
              <span className="text-xs font-medium text-muted">图标（可选）</span>
              <IconPicker value={icon} onChange={setIcon} fallbackName={abbr || name || 'B'} />
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">简短说明</span>
            <input
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="留空时 Homepage 显示域名"
            />
          </label>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted">附加链接（多链接书签）</span>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() =>
                  setExtraLinks((prev) => [...prev, { href: '', abbr: '', icon: '', description: '' }])
                }
              >
                <Plus className="w-3.5 h-3.5" />
                添加子链接
              </button>
            </div>
            {extraLinks.map((link, idx) => (
              <div key={idx} className="card p-3 space-y-2 bg-surface-2/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-ink">附加链接 #{idx + 1}</span>
                  <button
                    type="button"
                    className="p-1 text-muted hover:text-danger"
                    onClick={() => setExtraLinks((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="删除附加链接"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  className="input h-8 text-xs"
                  placeholder="https://..."
                  value={link.href}
                  onChange={(e) =>
                    setExtraLinks((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, href: e.target.value } : item))
                    )
                  }
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    className="input h-8 text-xs"
                    placeholder="缩写 / 图标"
                    value={link.abbr}
                    onChange={(e) =>
                      setExtraLinks((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, abbr: e.target.value } : item))
                      )
                    }
                  />
                  <input
                    className="input h-8 text-xs"
                    placeholder="说明"
                    value={link.description}
                    onChange={(e) =>
                      setExtraLinks((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, description: e.target.value } : item
                        )
                      )
                    }
                  />
                </div>
              </div>
            ))}
          </div>

          <details className="card p-3">
            <summary className="text-xs font-medium text-muted cursor-pointer select-none">
              其他书签 YAML 字段
            </summary>
            <textarea
              className="textarea font-mono text-xs mt-2.5"
              rows={4}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              spellCheck={false}
            />
          </details>
        </form>
      </SlideOver>

      <DiffModal
        open={diffModal.open}
        title="bookmarks.yaml 保存前变更预览"
        diff={diffModal.diff}
        changed={diffModal.changed}
        loading={saving}
        onConfirm={() => submit(false)}
        onClose={() => setDiffModal((prev) => ({ ...prev, open: false }))}
      />
    </>
  );
}
