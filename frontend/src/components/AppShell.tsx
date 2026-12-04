import React, { useState } from 'react';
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
  PanelTop,
  RefreshCw,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme, type ThemeMode } from '@/context/ThemeContext';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: '内容工作台',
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
    title: '站点配置',
    items: [{ to: '/settings', label: '站点与安全设置', icon: SlidersHorizontal }],
  },
  {
    title: '维护工具',
    items: [
      { to: '/yaml', label: '配置文件 YAML', icon: Code2 },
      { to: '/backups', label: '备份中心', icon: Archive },
      { to: '/compatibility', label: '版本兼容性', icon: ShieldCheck },
      { to: '/widget-schema', label: 'Schema 同步', icon: RefreshCw },
      { to: '/audit', label: '审计日志', icon: FileClock },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/compose': '首页画布',
  '/widgets': '顶部组件',
  '/widget-center': 'Widget 模板库',
  '/docker': 'Docker 容器',
  '/proxmox': 'Proxmox 资源',
  '/settings': '站点与安全设置',
  '/yaml': '配置文件 YAML',
  '/backups': '备份中心',
  '/compatibility': '版本兼容性',
  '/widget-schema': 'Schema 同步',
  '/audit': '审计日志',
};

export function AppShell() {
  const { auth, logout } = useAuth();
  const { mode, setMode } = useTheme();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentTitle =
    Object.entries(ROUTE_TITLES).find(([prefix]) => location.pathname.startsWith(prefix))?.[1] ||
    'Homepage Admin';

  const cycleTheme = () => {
    const order: ThemeMode[] = ['system', 'light', 'dark'];
    setMode(order[(order.indexOf(mode) + 1) % order.length]);
  };

  const ThemeIcon = mode === 'dark' ? Moon : mode === 'light' ? Sun : Monitor;
  const themeLabel = mode === 'dark' ? '深色' : mode === 'light' ? '浅色' : '跟随系统';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-rail border-r border-line select-none">
      <div className="h-14 px-4 flex items-center justify-between border-b border-line shrink-0">
        <NavLink
          to="/compose"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 text-ink font-semibold tracking-tight"
        >
          <span className="w-7 h-7 rounded-lg bg-accent text-white grid place-items-center shadow-sm">
            <LayoutGrid className="w-4 h-4" />
          </span>
          <span className="text-[15px]">
            Homepage <span className="text-muted font-normal">Admin</span>
          </span>
        </NavLink>
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-md text-muted hover:text-ink hover:bg-surface-2"
          onClick={() => setMobileOpen(false)}
          aria-label="关闭导航"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5" aria-label="主导航">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title}>
            <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">
              {section.title}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors ${
                        isActive
                          ? 'bg-accent-soft text-accent'
                          : 'text-muted hover:text-ink hover:bg-surface-2/80'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-line space-y-2 shrink-0">
        {auth?.homepage_url && (
          <a
            href={auth.homepage_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-muted hover:text-ink hover:bg-surface-2 transition-colors"
          >
            <span>打开 Homepage</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
        <div className="flex items-center gap-1.5 px-2 py-1">
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-ink truncate">{auth?.username || 'admin'}</div>
            <div className="text-[11px] text-subtle">v{auth?.version || '0.6.0'}</div>
          </div>
          <button
            type="button"
            onClick={cycleTheme}
            className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-surface-2 transition-colors"
            title={`主题：${themeLabel}（点击切换）`}
            aria-label={`切换主题，当前为${themeLabel}`}
          >
            <ThemeIcon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="p-1.5 rounded-md text-muted hover:text-danger hover:bg-surface-2 transition-colors"
            title="退出登录"
            aria-label="退出登录"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10 shadow-2xl">{sidebarContent}</aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-30 h-13 px-3 bg-rail/95 backdrop-blur border-b border-line flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-surface-2"
            aria-label="打开导航"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-semibold text-sm text-ink truncate">{currentTitle}</span>
        </header>

        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
