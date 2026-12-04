import React, { useMemo, useState } from 'react';
import { Search, Sparkles, X } from 'lucide-react';
import { ICON_CATEGORIES, POPULAR_ICONS } from '@/lib/icons';
import { ServiceIcon } from './ServiceIcon';

interface IconPickerProps {
  value: string;
  onChange: (value: string) => void;
  fallbackName?: string;
  placeholder?: string;
}

export function IconPicker({
  value,
  onChange,
  fallbackName = 'App',
  placeholder = 'sh-jellyfin / mdi-server / service.png / https://...',
}: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('全部');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return POPULAR_ICONS.filter((item) => {
      if (category !== '全部' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.value.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <ServiceIcon icon={value} name={fallbackName} size="md" />
        <input
          className="input flex-1"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
        <button
          type="button"
          className="btn btn-secondary shrink-0"
          onClick={() => setOpen((prev) => !prev)}
        >
          <Sparkles className="w-3.5 h-3.5" />
          图标库
        </button>
      </div>

      {open && (
        <div className="card p-3 space-y-2.5 shadow-md border-line-strong">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                className="input pl-8 h-8 text-xs"
                placeholder="搜索常用图标（如 jellyfin、proxmox、docker、nas…）"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
            </div>
            <button
              type="button"
              className="p-1.5 rounded text-muted hover:text-ink hover:bg-surface-2"
              onClick={() => setOpen(false)}
              aria-label="收起图标库"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {['全部', ...ICON_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors ${
                  category === cat
                    ? 'bg-accent text-white'
                    : 'bg-surface-2 text-muted hover:text-ink'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-52 overflow-y-auto pr-1">
            {filtered.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => {
                  onChange(item.value);
                  setOpen(false);
                }}
                className={`flex items-center gap-2 p-1.5 rounded-lg border text-left transition-colors ${
                  value === item.value
                    ? 'border-accent bg-accent-soft'
                    : 'border-line hover:bg-surface-2'
                }`}
                title={item.value}
              >
                <ServiceIcon icon={item.value} name={item.label} size="sm" />
                <span className="text-xs text-ink truncate">{item.label}</span>
              </button>
            ))}
            {filtered.length === 0 && (
              <div className="col-span-full py-6 text-center text-xs text-muted">
                没有匹配的预置图标，可直接在输入框填写 <code>sh-*</code>、<code>mdi-*</code> 或图片 URL。
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
