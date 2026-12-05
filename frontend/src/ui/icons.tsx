import React, { useEffect, useMemo, useState } from 'react';
import { LibraryBig } from 'lucide-react';
import { ICON_CATEGORIES, POPULAR_ICONS, resolveHomepageIconUrl } from '@/lib/icons';
import { Button, cn } from './core';
import { Popover } from './overlay';
import { SearchInput } from './layout';

const SIZE = {
  xs: 'size-5 text-[9.5px] rounded-md',
  sm: 'size-7 text-[11px] rounded-lg',
  md: 'size-9 text-[12.5px] rounded-xl',
  lg: 'size-12 text-[15px] rounded-2xl',
} as const;

export type ServiceIconSize = keyof typeof SIZE;

/** Homepage-style icon preview — clean borderless image just like gethomepage, soft tinted monogram fallback. */
export function ServiceIcon({
  icon,
  name,
  abbr,
  kind = 'services',
  size = 'md',
  className,
}: {
  icon?: string;
  name: string;
  abbr?: string;
  kind?: 'services' | 'bookmarks';
  size?: ServiceIconSize;
  className?: string;
}) {
  const url = resolveHomepageIconUrl(icon);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const rawAbbr = (abbr || '').trim();
  const initials = rawAbbr ? rawAbbr.slice(0, 4) : (name || '?').trim().slice(0, 2).toUpperCase();
  const isLongAbbr = rawAbbr.length >= 3;

  if (url && !failed) {
    return (
      <span className={cn('grid place-items-center shrink-0 overflow-hidden', SIZE[size], className)}>
        <img src={url} alt="" loading="lazy" className="size-full object-contain" onError={() => setFailed(true)} />
      </span>
    );
  }
  return (
    <span
      className={cn(
        'grid place-items-center shrink-0 font-semibold tracking-tight leading-none',
        kind === 'bookmarks' ? 'bg-info/12 text-info' : 'bg-accent-soft text-accent',
        SIZE[size],
        isLongAbbr && 'w-auto min-w-8 px-1.5 text-[10.5px]',
        className
      )}
    >
      {initials}
    </span>
  );
}

/** Text input + preset icon library popover. */
export function IconPicker({
  value,
  onChange,
  fallbackName = 'App',
  placeholder = 'sh-jellyfin / mdi-server / service.png / https://…',
}: {
  value: string;
  onChange: (value: string) => void;
  fallbackName?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('全部');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return POPULAR_ICONS.filter((it) => {
      if (category !== '全部' && it.category !== category) return false;
      if (!q) return true;
      return it.label.toLowerCase().includes(q) || it.value.toLowerCase().includes(q) || it.category.toLowerCase().includes(q);
    });
  }, [query, category]);

  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      align="start"
      className="w-[min(440px,calc(100vw-32px))] p-0"
      anchor={
        <div className="flex items-center gap-2.5">
          <ServiceIcon icon={value} name={fallbackName} size="md" />
          <input
            className="field-control font-mono text-[14.5px] flex-1 min-w-0"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
          />
          <Button icon={LibraryBig} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            图标库
          </Button>
        </div>
      }
    >
      <div className="p-3 border-b border-line space-y-2.5">
        <SearchInput value={query} onChange={setQuery} placeholder="搜索 jellyfin、proxmox、nas…" autoFocus />
        <div className="flex flex-wrap gap-1.5">
          {['全部', ...ICON_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={cn(
                'h-7 px-3 rounded-full text-[13px] cursor-pointer transition-colors',
                category === cat ? 'bg-accent-soft text-accent font-medium' : 'bg-sunken text-dim hover:text-fg'
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 p-2 max-h-64 overflow-y-auto">
        {filtered.map((it) => (
          <button
            key={it.value}
            type="button"
            title={it.value}
            onClick={() => {
              onChange(it.value);
              setOpen(false);
            }}
            className={cn(
              'flex items-center gap-2 p-2 rounded-xl border text-left cursor-pointer transition-colors',
              value === it.value ? 'border-accent/40 bg-accent-soft' : 'border-transparent hover:bg-hover'
            )}
          >
            <ServiceIcon icon={it.value} name={it.label} size="sm" />
            <span className="text-[12.5px] text-fg truncate">{it.label}</span>
          </button>
        ))}
        {filtered.length === 0 && (
          <div className="hint col-span-full py-8 text-center text-[12.5px] text-faint">
            没有匹配的预置图标，可直接填写 <code>sh-*</code>、<code>mdi-*</code> 或图片 URL。
          </div>
        )}
      </div>
    </Popover>
  );
}
