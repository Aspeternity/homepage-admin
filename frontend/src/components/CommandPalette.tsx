import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  Blocks,
  Box,
  Code2,
  CornerDownLeft,
  FileClock,
  FolderPlus,
  LayoutGrid,
  Moon,
  PanelTop,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useTheme } from '@/context/ThemeContext';
import type { StudioState } from '@/types';
import { ServiceIcon } from './ServiceIcon';

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { resolved, setMode } = useTheme();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [studio, setStudio] = useState<StudioState | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIdx(0);
    apiFetch<StudioState>('/studio').then(setStudio).catch(() => {});
  }, [open]);

  const commands = useMemo<CommandItem[]>(() => {
    const go = (path: string, state?: any) => () => {
      onClose();
      navigate(path, state ? { state } : undefined);
    };

    const list: CommandItem[] = [
      { id: 'nav-compose', group: '快速跳转', label: '首页画布 Studio', subtitle: '可视化管理分组、服务、书签与标签', icon: <LayoutGrid className="w-4 h-4 text-accent" />, action: go('/compose') },
      { id: 'nav-widgets', group: '快速跳转', label: '顶部信息组件', subtitle: 'widgets.yaml 页头组件', icon: <PanelTop className="w-4 h-4 text-sky-400" />, action: go('/widgets') },
      { id: 'nav-center', group: '快速跳转', label: 'Widget 模板库', subtitle: '160+ 官方服务组件模板', icon: <Blocks className="w-4 h-4 text-violet-400" />, action: go('/widget-center') },
      { id: 'nav-docker', group: '快速跳转', label: 'Docker 容器发现', subtitle: '发现容器并一键导入首页', icon: <Box className="w-4 h-4 text-cyan-400" />, action: go('/docker') },
      { id: 'nav-proxmox', group: '快速跳转', label: 'Proxmox 资源', subtitle: 'VM / LXC 节点状态与绑定', icon: <Server className="w-4 h-4 text-amber-400" />, action: go('/proxmox') },
      { id: 'nav-settings', group: '快速跳转', label: '站点与安全设置', subtitle: '主题外观、Providers、Kubernetes、改密', icon: <SlidersHorizontal className="w-4 h-4 text-emerald-400" />, action: go('/settings') },
      { id: 'nav-yaml', group: '快速跳转', label: '配置文件 YAML 编辑器', subtitle: 'CodeMirror 6 语法高亮与 Diff 校验', icon: <Code2 className="w-4 h-4 text-indigo-400" />, action: go('/yaml') },
      { id: 'nav-backups', group: '快速跳转', label: '备份中心', subtitle: '快照、对比、ZIP 导出与导入', icon: <Archive className="w-4 h-4 text-pink-400" />, action: go('/backups') },
      { id: 'nav-compat', group: '快速跳转', label: '版本兼容性中心', subtitle: 'Homepage 2.x 检测与 Compose 生成器', icon: <ShieldCheck className="w-4 h-4 text-ok" />, action: go('/compatibility') },
      { id: 'nav-schema', group: '快速跳转', label: 'Widget Schema 同步', subtitle: '同步官方仓库最新组件字段', icon: <RefreshCw className="w-4 h-4 text-muted" />, action: go('/widget-schema') },
      { id: 'nav-audit', group: '快速跳转', label: '操作审计日志', subtitle: '查看配置与敏感操作记录', icon: <FileClock className="w-4 h-4 text-muted" />, action: go('/audit') },
      {
        id: 'act-theme',
        group: '快捷操作',
        label: resolved === 'dark' ? '切换为浅色外观' : '切换为深色外观',
        subtitle: '即时切换控制台明暗主题',
        icon: resolved === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-400" />,
        action: () => {
          setMode(resolved === 'dark' ? 'light' : 'dark');
          onClose();
        },
      },
      {
        id: 'act-new-group',
        group: '快捷操作',
        label: '新建首页分组',
        subtitle: '在首页画布中打开新建分组抽屉',
        icon: <FolderPlus className="w-4 h-4 text-accent" />,
        action: go('/compose', { openNewGroup: true }),
      },
    ];

    if (studio) {
      for (const g of studio.groups) {
        if (g.kind === 'layout') continue;
        for (const item of g.items) {
          list.push({
            id: `item-${g.id}-${item.index}`,
            group: g.kind === 'services' ? '服务条目' : '书签条目',
            label: item.name,
            subtitle: `${g.name}${item.description ? ` · ${item.description}` : ''}`,
            icon: <ServiceIcon icon={item.icon} name={item.name} kind={g.kind} size="sm" />,
            action: go('/compose', {
              editItem: { kind: g.kind, groupIndex: g.index, itemIndex: item.index },
            }),
          });
        }
      }
    }

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 14);
    return list
      .filter((c) => `${c.label} ${c.subtitle || ''} ${c.group}`.toLowerCase().includes(q))
      .slice(0, 18);
  }, [studio, query, navigate, onClose, resolved, setMode]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(commands.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && commands[selectedIdx]) {
        e.preventDefault();
        commands[selectedIdx].action();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, commands, selectedIdx, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[85] flex items-start justify-center pt-[12vh] px-4" role="dialog" aria-modal="true" aria-label="快捷命令面板">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs anim-fade"
        onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      />
      <div className="relative z-10 w-full max-w-xl glass-panel rounded-2xl overflow-hidden anim-scale">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-line">
          <Search className="w-4 h-4 text-accent shrink-0" />
          <input
            className="w-full bg-transparent text-sm text-ink placeholder:text-subtle focus:outline-none"
            placeholder="搜索页面、服务、书签或操作…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-surface-2 border border-line text-subtle">ESC</kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {commands.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted">没有匹配的命令或条目</div>
          ) : (
            commands.map((cmd, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={cmd.action}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                    active ? 'bg-accent-soft text-ink' : 'hover:bg-surface-2/60 text-ink'
                  }`}
                >
                  <span className="w-7 h-7 rounded-lg bg-surface-2 border border-line grid place-items-center shrink-0">
                    {cmd.icon}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium truncate">{cmd.label}</div>
                    {cmd.subtitle && <div className="text-[11px] text-muted truncate">{cmd.subtitle}</div>}
                  </div>
                  <span className="text-[10px] text-subtle shrink-0">{cmd.group}</span>
                  {active && <CornerDownLeft className="w-3.5 h-3.5 text-accent shrink-0" />}
                </button>
              );
            })
          )}
        </div>

        <footer className="px-4 py-2 border-t border-line bg-surface-2/40 flex items-center justify-between text-[11px] text-subtle">
          <span>↑↓ 导航 · Enter 执行</span>
          <span>⌘K / Ctrl+K 随时唤起</span>
        </footer>
      </div>
    </div>
  );
}
