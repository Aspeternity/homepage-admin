import React, { useEffect, useState } from 'react';
import { Eye, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { BookmarkItem, BookmarkLink, StudioGroup, StudioState } from '@/types';
import {
  Button,
  DiffModal,
  Field,
  IconButton,
  IconPicker,
  Input,
  SectionTitle,
  Select,
  Sheet,
  Textarea,
} from '@/ui';

export interface BookmarkEditorProps {
  open: boolean;
  studio: StudioState;
  groupIndex: number;
  editingItem: BookmarkItem | null;
  onSaved: (next: StudioState) => void;
  onClose: () => void;
}

export function BookmarkEditor({
  open,
  studio,
  groupIndex,
  editingItem,
  onSaved,
  onClose,
}: BookmarkEditorProps) {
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
      <Sheet
        open={open}
        onClose={onClose}
        width="sm"
        eyebrow="bookmarks.yaml"
        title={editingItem ? `编辑书签 · ${editingItem.name}` : '新增书签'}
        description="支持图标选择与多链接书签"
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              icon={Eye}
              disabled={saving || !name.trim() || !href.trim()}
              onClick={() => submit(true)}
            >
              预览变更
            </Button>
            <div className="flex items-center gap-2 ml-auto">
              <Button variant="ghost" onClick={onClose} disabled={saving}>
                取消
              </Button>
              <Button
                type="submit"
                form="studio-bookmark-form"
                variant="primary"
                loading={saving}
                disabled={!name.trim() || !href.trim()}
              >
                保存书签
              </Button>
            </div>
          </div>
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
            <Field label="书签名称" required htmlFor="bmk-name">
              <Input
                id="bmk-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="GitHub"
                autoFocus
              />
            </Field>
            <Field label="所属分组" htmlFor="bmk-group">
              <Select
                id="bmk-group"
                value={String(targetGroup)}
                onChange={(e) => setTargetGroup(Number(e.target.value))}
                options={bookmarkGroups.map((g) => ({ value: String(g.index), label: g.name }))}
              />
            </Field>
          </div>

          <Field label="访问地址" required htmlFor="bmk-href">
            <Input
              id="bmk-href"
              mono
              required
              value={href}
              onChange={(e) => setHref(e.target.value)}
              placeholder="https://github.com"
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="缩写（无图标时）" htmlFor="bmk-abbr">
              <Input
                id="bmk-abbr"
                mono
                maxLength={8}
                value={abbr}
                onChange={(e) => setAbbr(e.target.value)}
                placeholder="GH"
              />
            </Field>
            <Field label="图标（可选）" className="sm:col-span-2">
              <IconPicker value={icon} onChange={setIcon} fallbackName={abbr || name || 'B'} />
            </Field>
          </div>

          <Field label="简短说明" htmlFor="bmk-desc">
            <Input
              id="bmk-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="留空时 Homepage 显示域名"
            />
          </Field>

          <div className="pt-2 border-t border-line space-y-2.5">
            <SectionTitle
              action={
                <Button
                  size="xs"
                  variant="secondary"
                  icon={Plus}
                  onClick={() =>
                    setExtraLinks((prev) => [...prev, { href: '', abbr: '', icon: '', description: '' }])
                  }
                >
                  添加子链接
                </Button>
              }
            >
              附加链接（多链接书签）
            </SectionTitle>

            {extraLinks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-2 px-3 py-4 text-center text-[13px] text-faint">
                暂无附加子链接。点击右上角「添加子链接」为一个书签条目附加多个入口。
              </div>
            ) : (
              extraLinks.map((link, idx) => (
                <div key={idx} className="rounded-xl border border-line bg-sunken/40 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11.5px] text-dim">附加链接 #{idx + 1}</span>
                    <IconButton
                      icon={Trash2}
                      label={`删除附加链接 #${idx + 1}`}
                      size="xs"
                      tone="danger"
                      onClick={() => setExtraLinks((prev) => prev.filter((_, i) => i !== idx))}
                    />
                  </div>
                  <Input
                    mono
                    placeholder="https://..."
                    value={link.href}
                    onChange={(e) =>
                      setExtraLinks((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, href: e.target.value } : item))
                      )
                    }
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      placeholder="缩写"
                      value={link.abbr}
                      onChange={(e) =>
                        setExtraLinks((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, abbr: e.target.value } : item))
                        )
                      }
                    />
                    <Input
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
              ))
            )}
          </div>

          <details className="rounded-xl border border-line bg-sunken/30 p-3">
            <summary className="text-[12.5px] font-medium text-dim cursor-pointer select-none">
              其他书签 YAML 字段
            </summary>
            <Textarea
              mono
              className="mt-2.5"
              rows={4}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              spellCheck={false}
            />
          </details>
        </form>
      </Sheet>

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
