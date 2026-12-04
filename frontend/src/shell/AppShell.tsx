import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ArrowUpRight,
  LayoutGrid,
  LogOut,
  Menu as MenuIcon,
  Monitor,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme, type ThemeMode } from '@/context/ThemeContext';
import { cn, IconButton, Kbd, Menu, StatusDot } from '@/ui';
import { NAV, SETTINGS_LEAF, findActive } from './nav';
import { CommandPalette } from './CommandPalette';

export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <span
      className="relative inline-grid place-items-center rounded-xl bg-accent text-on-accent shadow-xs shrink-0"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <LayoutGrid style={{ width: Math.round(size * 0.54), height: Math.round(size * 0.54) }} strokeWidth={2.2} />
    </span>
  );
}

const THEME_ICON: Record<ThemeMode, typeof Sun> = { system: Monitor, light: Sun, dark: Moon };
const THEME_LABEL: Record<ThemeMode, string> = { system: '跟随系统', light: '浅色模式', dark: '深色模式' };

export function AppShell() {
  const { auth, logout } = useAuth();
  const { mode, setMode } = useTheme();
  const location = useLocation();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const active = findActive(location.pathname);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    document.title = active ? `${active.leaf.title} · Homepage Admin` : 'Homepage Admin';
    setMobileOpen(false);
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const ThemeIcon = THEME_ICON[mode];
  const SettingsIcon = SETTINGS_LEAF.icon;
  const isSettingsActive = active?.leaf.to === SETTINGS_LEAF.to;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-raised">
      {/* Clean Brand Header */}
      <div className="h-[68px] px-5 flex items-center justify-between shrink-0 border-b border-line/70">
        <NavLink to="/compose" className="flex items-center gap-3 min-w-0">
          <BrandMark size={36} />
          <div className="min-w-0">
            <div className="text-[17px] font-bold tracking-tight text-fg leading-none truncate">
              Homepage Admin
            </div>
            <div className="text-[12.5px] text-faint font-mono mt-1 leading-none">
              v{auth?.version || '0.6.0'}
            </div>
          </div>
        </NavLink>
        <IconButton icon={X} label="关闭导航" size="sm" className="lg:hidden" onClick={() => setMobileOpen(false)} />
      </div>

      {/* Streamlined Navigation */}
      <nav className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6" aria-label="侧边导航">
        {NAV.map((section) => (
          <div key={section.id} className="space-y-1">
            <div className="px-3 pb-1 text-[12.5px] font-medium text-faint">{section.label}</div>
            {section.items.map((leaf) => {
              const Icon = leaf.icon;
              const isActive = active?.leaf.to === leaf.to;
              return (
                <NavLink
                  key={leaf.to}
                  to={leaf.to}
                  className={cn(
                    'flex items-center gap-3 h-11 px-3.5 rounded-xl text-[15.5px] transition-colors',
                    isActive
                      ? 'bg-accent-soft text-accent font-semibold'
                      : 'text-dim hover:text-fg hover:bg-hover'
                  )}
                >
                  <Icon className={cn('size-[19px] shrink-0', isActive ? 'text-accent' : 'text-faint')} />
                  <span className="truncate">{leaf.label}</span>
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Clean Footer: Settings + Account */}
      <div className="px-3.5 pt-3.5 pb-4 border-t border-line/80 space-y-2.5 shrink-0">
        <NavLink
          to={SETTINGS_LEAF.to}
          className={cn(
            'flex items-center gap-3 h-11 px-3.5 rounded-xl text-[15.5px] transition-colors',
            isSettingsActive
              ? 'bg-accent-soft text-accent font-semibold'
              : 'text-dim hover:text-fg hover:bg-hover'
          )}
        >
          <SettingsIcon className={cn('size-[19px] shrink-0', isSettingsActive ? 'text-accent' : 'text-faint')} />
          <span>{SETTINGS_LEAF.label}</span>
        </NavLink>

        <div className="flex items-center gap-3 px-2 pt-1">
          <span className="size-10 rounded-full bg-sunken border border-line text-fg font-semibold text-[14.5px] grid place-items-center shrink-0">
            {(auth?.username || 'A').slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium text-fg truncate">{auth?.username || 'admin'}</div>
            <div className="text-[12.5px] text-faint">管理员</div>
          </div>
          <IconButton icon={LogOut} label="退出登录" size="sm" onClick={() => logout()} />
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas" style={{ ['--shell-h' as any]: '64px' }}>
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0 border-r border-line sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[75] lg:hidden">
          <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px] animate-veil" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-[272px] max-w-[85vw] border-r border-line shadow-overlay animate-rise">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Right Main Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 h-[64px] bg-canvas/85 backdrop-blur-md border-b border-line/80 px-5 sm:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <IconButton icon={MenuIcon} label="打开导航" size="sm" className="lg:hidden" onClick={() => setMobileOpen(true)} />
            {active && (
              <div className="flex items-center gap-2 text-[15px] min-w-0">
                <span className="text-faint hidden sm:inline">{active.section.label}</span>
                <span className="text-line-2 hidden sm:inline">/</span>
                <span className="font-medium text-fg truncate">{active.leaf.title}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden sm:inline-flex items-center gap-2.5 h-10 px-4 rounded-full border border-line bg-raised text-[14.5px] text-faint hover:text-dim hover:border-line-2 cursor-pointer transition-colors"
            >
              <Search className="size-4" />
              <span>快速搜索…</span>
              <Kbd className="ml-1">Ctrl K</Kbd>
            </button>
            <IconButton icon={Search} label="搜索" size="sm" className="sm:hidden" onClick={() => setCmdOpen(true)} />

            {auth?.homepage_url && (
              <a
                href={auth.homepage_url}
                target="_blank"
                rel="noopener noreferrer"
                title={auth.homepage_url}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-line bg-raised text-[13.5px] font-medium text-fg hover:border-accent/40 hover:text-accent transition-colors"
              >
                <StatusDot tone="ok" />
                <span>打开 Homepage</span>
                <ArrowUpRight className="size-3.5 text-faint" />
              </a>
            )}

            <Menu
              width={164}
              trigger={({ onClick }) => (
                <IconButton icon={ThemeIcon} label={`主题：${THEME_LABEL[mode]}`} size="sm" onClick={onClick} />
              )}
              items={(['system', 'light', 'dark'] as ThemeMode[]).map((m) => ({
                label: THEME_LABEL[m],
                icon: THEME_ICON[m],
                hint: mode === m ? '●' : undefined,
                onSelect: () => setMode(m),
              }))}
            />
          </div>
        </header>

        <main className="flex-1 min-w-0 flex flex-col">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
