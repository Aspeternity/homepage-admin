import React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/ui';

// Homepage official Tailwind theme color previews (data mapping for Homepage's settings.yaml color option)
const COLOR_HEX: Record<string, { hex: string; label: string }> = {
  slate: { hex: '#64748b', label: 'Slate' },
  gray: { hex: '#6b7280', label: 'Gray' },
  zinc: { hex: '#71717a', label: 'Zinc' },
  neutral: { hex: '#737373', label: 'Neutral' },
  stone: { hex: '#78716c', label: 'Stone' },
  red: { hex: '#ef4444', label: 'Red' },
  rose: { hex: '#f43f5e', label: 'Rose' },
  pink: { hex: '#ec4899', label: 'Pink' },
  fuchsia: { hex: '#d946ef', label: 'Fuchsia' },
  purple: { hex: '#a855f7', label: 'Purple' },
  violet: { hex: '#8b5cf6', label: 'Violet' },
  indigo: { hex: '#6366f1', label: 'Indigo' },
  blue: { hex: '#3b82f6', label: 'Blue' },
  sky: { hex: '#0ea5e9', label: 'Sky' },
  cyan: { hex: '#06b6d4', label: 'Cyan' },
  teal: { hex: '#14b8a6', label: 'Teal' },
  emerald: { hex: '#10b981', label: 'Emerald' },
  green: { hex: '#22c55e', label: 'Green' },
  lime: { hex: '#84cc16', label: 'Lime' },
  yellow: { hex: '#eab308', label: 'Yellow' },
  amber: { hex: '#f59e0b', label: 'Amber' },
  white: { hex: '#f8fafc', label: 'White' },
};

export function ColorSwatchPicker({
  colors,
  value,
  onChange,
}: {
  colors: string[];
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
      <button
        type="button"
        onClick={() => onChange('')}
        className={cn(
          'flex items-center gap-2 h-10 px-3 rounded-xl border text-[14.5px] cursor-pointer transition-colors',
          value === ''
            ? 'border-accent bg-accent-soft text-accent font-medium'
            : 'border-line bg-raised text-dim hover:text-fg hover:border-line-2'
        )}
      >
        <span className="size-3.5 rounded-xs border border-dashed border-line-2 bg-sunken shrink-0" />
        <span className="truncate">默认</span>
      </button>
      {colors.map((c) => {
        const swatch = COLOR_HEX[c] || { hex: '#737373', label: c };
        const active = value === c;
        return (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            title={swatch.label}
            aria-label={`选择配色 ${swatch.label}`}
            aria-pressed={active}
            className={cn(
              'flex items-center gap-2 h-10 px-3 rounded-xl border text-[14.5px] cursor-pointer transition-colors min-w-0',
              active
                ? 'border-accent bg-accent-soft text-fg font-medium'
                : 'border-line bg-raised text-dim hover:text-fg hover:border-line-2'
            )}
          >
            <span
              className="size-4 rounded-xs border border-line-2 shrink-0 grid place-items-center"
              style={{ backgroundColor: swatch.hex }}
            >
              {active && <Check className="size-3 text-white drop-shadow" strokeWidth={3} />}
            </span>
            <span className="font-mono text-[13.5px] truncate">{c}</span>
          </button>
        );
      })}
    </div>
  );
}
