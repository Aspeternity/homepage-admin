import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Archive,
  Blocks,
  Box,
  Code2,
  ExternalLink,
  FileClock,
  LayoutGrid,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PanelTop,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme, type ThemeMode } from '@/context/ThemeContext';
import { CommandPalette } from '@/components/CommandPalette';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: '工作台',
    items: [
      { to: '/compose', label: '首页画布', icon: LayoutGrid },
      { to: '/widgets', label: '顶部组件', icon: PanelTop },
      { to: '/widget-center', label: 'Widget 模板库', icon: Blocks },
    ],
  },
  {
    title: '资源发现',
    items: [
      { to: '/docker', label: 'Docker 容器', icon: Box },
      { to: '/proxmox', label: 'Proxmox 资源', icon: Server },
    ],
  },
  {
    title: '配置',
    items: [{ to: '/settings', label: '站点与安全', icon: SlidersHorizontal }],
  },
  {
    title: '维护工具',
    items: [
      { to: '/yaml', label: 'YAML 编辑器', icon: Code2 },
      { to: '/backups', label: '备份中心', icon: Archive },
      { to: '/compatibility', label: '版本兼容性', icon: ShieldCheck },
      { to: '/widget-schema', label: 'Schema 同步', icon: RefreshCw },
      { to: '/audit', label: '审计日志', icon: FileClock },
    ],
  },
];

const ROUTE_META: Record<string, { title: string; group: string }> = {
  '/compose': { title: '首页画布 Studio', group: '工作台' },
  '/widgets': { title: '顶部信息组件', group: '工作台' },
  '/widget-center': { title: 'Service Widget 模板库', group: '工作台' },
  '/docker': { title: 'Docker 容器发现', group: '资源发现' },
  '/proxmox': { title: 'Proxmox VE 资源', group: '资源发现' },
  '/settings': { title: '站点与安全设置', group: '配置' },
  '/yaml': { title: '配置文件编辑器', group: '维护工具' },
  '/backups': { title: '备份中心', group: '维护工具' },
  '/compatibility': { title: 'Homepage 兼容性中心', group: '维护工具' },
  '/widget-schema': { title: 'Widget Schema 同步', group: '维护工具' },
  '/audit': { title: '操作审计日志', group: '维护工具' },
};

export function AppShell() {
  const { auth, logout } = useAuth();
  const { mode, setMode } = useTheme();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [cmdOpen, setCmdOpen] = useState(false);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sidebar-collapsed', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const currentMeta =
    Object.entries(ROUTE_META).find(([prefix]) => location.pathname.startsWith(prefix))?.[1] || {
      title: 'Homepage Admin',
      group: '控制台',
    };

  const renderSidebar = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed;
    return (
      <div className="flex flex-col h-full glass-rail border-r border-line select-none">
        {/* Brand */}
        <div className={`h-14 px-3.5 flex items-center border-b border-line shrink-0 ${isCompact ? 'justify-center' : 'justify-between'}`}>
          <NavLink
            to="/compose"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 text-ink font-semibold tracking-tight min-w-0"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-violet-600 text-white grid place-items-center shadow-[0_4px_14px_-2px_rgba(99,102,241,0.55),inset_0_1px_0_rgba(255,255,255,0.28)] shrink-0">
              <LayoutGrid className="w-4 h-4" />
            </span>
            {!isCompact && (
              <div className="min-w-0">
                <div className="text-[14.5px] leading-tight truncate">
                  Homepage <span className="text-muted font-normal">Admin</span>
                </div>
                <div className="text-[10.5px] text-subtle font-normal">Studio v{auth?.version || '0.6.0'}</div>
              </div>
            )}
          </NavLink>
          {isMobile && (
            <button
              type="button"
              className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2"
              onClick={() => setMobileOpen(false)}
              aria-label="关闭导航"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5" aria-label="主导航">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title}>
              {!isCompact && (
                <div className="px-2.5 mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-subtle">
                  {section.title}
                </div>
              )}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={isCompact ? item.label : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        `relative flex items-center gap-2.5 rounded-xl text-[13px] font-medium transition-all ${
                          isCompact ? 'justify-center p-2.5' : 'px-2.5 py-2'
                        } ${
                          isActive
                            ? 'bg-accent-soft text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                            : 'text-muted hover:text-ink hover:bg-surface-2/80'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && !isCompact && (
                            <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-accent" />
                          )}
                          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-accent' : ''}`} />
                          {!isCompact && <span className="truncate">{item.label}</span>}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="p-2.5 border-t border-line space-y-2 shrink-0">
          {!isCompact ? (
            <div className="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-surface-2/60 border border-line">
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500/20 to-violet-500/20 border border-accent/25 text-accent font-semibold text-xs grid place-items-center shrink-0">
                {(auth?.username || 'A').slice(0, 1).toUpperCase()}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-ink truncate">{auth?.username || 'admin'}</div>
                <div className="text-[10.5px] text-subtle">管理员</div>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-surface transition-colors"
                title="退出登录"
                aria-label="退出登录"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => logout()}
              className="w-full p-2 rounded-xl text-muted hover:text-danger hover:bg-surface-2 grid place-items-center"
              title="退出登录"
              aria-label="退出登录"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex text-ink">
      {/* Desktop / Tablet Collapsible Glass Sidebar (visible from md: 768px up!) */}
      <aside
        className={`hidden md:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[244px]'
        }`}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs anim-fade"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10 shadow-2xl">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Glass Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 glass-rail border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2"
              aria-label="打开导航"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleCollapse}
              className="hidden md:inline-grid place-items-center p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2 transition-colors"
              title={collapsed ? '展开侧边栏' : '收起侧边栏'}
              aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <div className="flex items-center gap-1.5 text-xs min-w-0">
              <span className="hidden xl:inline whitespace-nowrap shrink-0 text-subtle">{currentMeta.group}</span>
              <span className="hidden xl:inline shrink-0 text-subtle/50">/</span>
              <span className="font-semibold text-ink text-[13.5px] whitespace-nowrap truncate">{currentMeta.title}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden sm:flex items-center gap-2 h-8 px-3 rounded-lg bg-surface-2/80 border border-line hover:border-line-strong text-xs text-muted hover:text-ink transition-all w-48 lg:w-64"
            >
              <Search className="w-3.5 h-3.5 text-subtle shrink-0" />
              <span className="flex-1 text-left truncate">快速搜索或执行命令…</span>
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-surface border border-line text-subtle font-mono">
                ⌘K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="sm:hidden p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2"
              aria-label="命令搜索"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* 3-Way Theme Pill */}
            <div
              className="inline-flex items-center p-0.5 rounded-lg bg-surface-2/90 border border-line"
              role="group"
              aria-label="主题切换"
            >
              {(
                [
                  ['system', Monitor, '跟随系统'],
                  ['light', Sun, '浅色模式'],
                  ['dark', Moon, '深色模式'],
                ] as [ThemeMode, React.ComponentType<{ className?: string }>, string][]
              ).map(([key, Icon, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMode(key)}
                  title={label}
                  aria-label={label}
                  aria-pressed={mode === key}
                  className={`p-1.5 rounded-md transition-all ${
                    mode === key
                      ? 'bg-surface text-accent shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>

            {auth?.homepage_url && (
              <a
                href={auth.homepage_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm btn-secondary hidden sm:inline-flex"
                title={auth.homepage_url}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-ok animate-pulse" />
                <span>Homepage</span>
                <ExternalLink className="w-3 h-3 text-muted" />
              </a>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
