import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { StudioState } from '@/types';

interface TabManagerModalProps {
  open: boolean;
  studio: StudioState;
  onUpdated: (next: StudioState) => void;
  onClose: () => void;
}

export function TabManagerModal({ open, studio, onUpdated, onClose }: TabManagerModalProps) {
  const { pushToast } = useToast();
  const [renamingTab, setRenamingTab] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const callTabApi = async (body: Record<string, any>, successMsg: string) => {
    setBusy(true);
    try {
      const next = await apiFetch<StudioState>('/studio/tabs', {
        method: 'POST',
        body: { revision: studio.revision, ...body },
      });
      onUpdated(next);
      pushToast({ kind: 'success', message: successMsg });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '更新标签失败。' });
    } finally {
      setBusy(false);
    }
  };

  const moveTab = (idx: number, dir: -1 | 1) => {
    const names = studio.tabs.map((t) => t.name);
    const target = idx + dir;
    if (target < 0 || target >= names.length) return;
    const [moved] = names.splice(idx, 1);
    names.splice(target, 0, moved);
    callTabApi({ action: 'reorder', ordered_tabs: names }, '标签顺序已更新。');
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="标签页管理">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      />
      <div className="relative z-10 w-full max-w-lg card shadow-2xl overflow-hidden">
        <header className="px-5 py-3.5 border-b border-line flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-ink">首页导航标签管理</h3>
            <p className="text-xs text-muted mt-0.5">调整标签顺序、改名及图标（分组归属可在分组设置或拖拽修改）</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-4 space-y-2 max-h-[60vh] overflow-y-auto">
          {studio.tabs.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted">
              当前还没有配置标签页。在任意分组的「分组设置」中填写「所属标签页」即可创建。
            </div>
          ) : (
            studio.tabs.map((tab, idx) => (
              <div
                key={tab.name}
                className="flex items-center gap-2 p-2.5 rounded-lg border border-line bg-surface-2/40"
              >
                <div className="flex flex-col gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy || idx === 0}
                    onClick={() => moveTab(idx, -1)}
                    className="p-0.5 rounded text-muted hover:text-ink disabled:opacity-25"
                    aria-label="上移标签"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy || idx === studio.tabs.length - 1}
                    onClick={() => moveTab(idx, 1)}
                    className="p-0.5 rounded text-muted hover:text-ink disabled:opacity-25"
                    aria-label="下移标签"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex-1 min-w-0">
                  {renamingTab === tab.name ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        className="input h-7 text-xs flex-1"
                        value={renameVal}
                        onChange={(e) => setRenameVal(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && renameVal.trim()) {
                            callTabApi(
                              { action: 'rename', tab: tab.name, new_name: renameVal.trim() },
                              `标签已重命名为「${renameVal.trim()}」。`
                            );
                            setRenamingTab(null);
                          }
                        }}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={busy || !renameVal.trim()}
                        onClick={() => {
                          callTabApi(
                            { action: 'rename', tab: tab.name, new_name: renameVal.trim() },
                            `标签已重命名为「${renameVal.trim()}」。`
                          );
                          setRenamingTab(null);
                        }}
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-ink truncate">{tab.name}</span>
                      <span className="badge">{tab.group_count} 组</span>
                    </div>
                  )}
                </div>

                <select
                  className="select h-8 w-28 text-xs shrink-0"
                  value={tab.icon}
                  disabled={busy}
                  aria-label={`${tab.name} 图标`}
                  onChange={(e) =>
                    callTabApi(
                      { action: 'icon', tab: tab.name, icon: e.target.value },
                      `已更新「${tab.name}」的图标。`
                    )
                  }
                >
                  <option value="">默认图标</option>
                  {Object.entries(studio.navigation_icons).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setRenamingTab(tab.name);
                    setRenameVal(tab.name);
                  }}
                  className="p-1.5 rounded text-muted hover:text-ink hover:bg-surface-2 shrink-0"
                  title="重命名标签"
                  aria-label={`重命名 ${tab.name}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <footer className="px-5 py-3 border-t border-line flex justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            完成
          </button>
        </footer>
      </div>
    </div>
  );
}
