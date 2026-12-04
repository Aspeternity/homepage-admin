import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, FolderPlus, Moon, Search, Sun } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useTheme } from '@/context/ThemeContext';
import type { StudioState } from '@/types';
import { cn, Kbd, ServiceIcon } from '@/ui';
import { NAV_LEAVES } from './nav';

interface Command {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  action: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { resolved, setMode } = useTheme();
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState(0);
  const [studio, setStudio] = useState<StudioState | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSel(0);
    apiFetch<StudioState>('/studio').then(setStudio).catch(() => {});
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const go = (path: string, state?: any) => () => {
      onClose();
      navigate(path, state ? { state } : undefined);
    };
    const list: Command[] = NAV_LEAVES.map((leaf) => {
      const Icon = leaf.icon;
      return {
        id: `nav-${leaf.to}`,
        group: '跳转页面',
        label: leaf.title,
        subtitle: leaf.description,
        icon: <Icon className="size-4" />,
        action: go(leaf.to),
      };
    });
    list.push(
      {
        id: 'act-new-group',
        group: '快捷操作',
        label: '新建首页分组',
        subtitle: '在首页编排中创建服务或书签分组',
        icon: <FolderPlus className="size-4" />,
        action: go('/compose', { openNewGroup: true }),
      },
      {
        id: 'act-theme',
        group: '快捷操作',
        label: resolved === 'dark' ? '切换到浅色模式' : '切换到深色模式',
        subtitle: '控制台主题外观',
        icon: resolved === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />,
        action: () => {
          setMode(resolved === 'dark' ? 'light' : 'dark');
          onClose();
        },
      }
    );
    if (studio) {
      for (const g of studio.groups) {
        if (g.kind === 'layout') continue;
        for (const item of g.items) {
          list.push({
            id: `item-${g.id}-${item.index}`,
            group: g.kind === 'services' ? '服务应用' : '书签',
            label: item.name,
            subtitle: `${g.layout.tab ? `${g.layout.tab} · ` : ''}${g.name}${item.description ? ` · ${item.description}` : ''}`,
            icon: <ServiceIcon icon={item.icon} name={item.name} kind={g.kind} size="xs" />,
            action: go('/compose', { editItem: { kind: g.kind, groupIndex: g.index, itemIndex: item.index } }),
          });
        }
      }
    }
    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 16);
    return list.filter((c) => `${c.label} ${c.subtitle || ''} ${c.group}`.toLowerCase().includes(q)).slice(0, 30);
  }, [studio, query, navigate, onClose, resolved, setMode]);

  useEffect(() => setSel(0), [query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((i) => Math.min(commands.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && commands[sel]) {
      e.preventDefault();
      commands[sel].action();
    }
  };

  let lastGroup = '';

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-start justify-center pt-[12vh] px-3" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px] animate-veil" onMouseDown={onClose} />
      <div className="relative w-full max-w-[580px] bg-raised border border-line rounded-[20px] shadow-overlay overflow-hidden animate-pop">
        <div className="flex items-center gap-3 px-5 h-14 border-b border-line">
          <Search className="size-4 text-faint" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索页面、服务应用、书签或快捷操作…"
            className="flex-1 bg-transparent outline-none text-[14.5px] text-fg placeholder:text-faint"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div ref={listRef} className="max-h-[54vh] overflow-y-auto p-2">
          {commands.length === 0 && <div className="py-12 text-center text-[13.5px] text-faint">没有匹配结果</div>}
          {commands.map((c, idx) => {
            const header = c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <React.Fragment key={c.id}>
                {header && <div className="text-[11px] font-medium text-faint px-3 pt-2.5 pb-1">{header}</div>}
                <button
                  type="button"
                  data-idx={idx}
                  onMouseMove={() => setSel(idx)}
                  onClick={c.action}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 h-11 rounded-xl text-left cursor-pointer transition-colors',
                    idx === sel ? 'bg-accent-soft' : ''
                  )}
                >
                  <span className={cn('grid place-items-center size-7 rounded-lg shrink-0', idx === sel ? 'text-accent' : 'text-dim')}>
                    {c.icon}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13.5px] font-medium text-fg truncate">{c.label}</span>
                    {c.subtitle && <span className="block text-[11.5px] text-faint truncate">{c.subtitle}</span>}
                  </span>
                  {idx === sel && <CornerDownLeft className="size-3.5 text-accent" />}
                </button>
              </React.Fragment>
            );
          })}
        </div>
        <div className="flex items-center gap-4 px-5 h-10 border-t border-line bg-sunken/40 text-[11.5px] text-faint">
          <span className="flex items-center gap-1.5"><Kbd>↑</Kbd><Kbd>↓</Kbd> 选择</span>
          <span className="flex items-center gap-1.5"><Kbd>Enter</Kbd> 执行</span>
          <span className="ml-auto font-mono">{commands.length} 项</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
