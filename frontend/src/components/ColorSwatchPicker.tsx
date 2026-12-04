import React from 'react';
import { Check } from 'lucide-react';

const COLOR_SWATCHES: Record<string, { hex: string; label: string }> = {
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

interface ColorSwatchPickerProps {
  colors: string[];
  value: string;
  onChange: (val: string) => void;
}

export function ColorSwatchPicker({ colors, value, onChange }: ColorSwatchPickerProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => onChange('')}
        className={`h-8 px-2.5 rounded-full text-xs font-medium border transition-all ${
          value === ''
            ? 'border-accent bg-accent-soft text-accent ring-2 ring-accent/25'
            : 'border-line bg-surface-2 text-muted hover:text-ink'
        }`}
      >
        默认
      </button>
      {colors.map((c) => {
        const swatch = COLOR_SWATCHES[c] || { hex: '#6366f1', label: c };
        const active = value === c;
        return (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            title={swatch.label}
            aria-label={`选择配色 ${swatch.label}`}
            className={`group relative w-8 h-8 rounded-full border transition-all grid place-items-center ${
              active
                ? 'scale-110 ring-2 ring-accent ring-offset-2 ring-offset-canvas border-white/60'
                : 'border-black/15 dark:border-white/15 hover:scale-105'
            }`}
            style={{ backgroundColor: swatch.hex }}
          >
            {active && (
              <Check
                className={`w-3.5 h-3.5 ${c === 'white' || c === 'yellow' || c === 'lime' ? 'text-slate-900' : 'text-white'}`}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
