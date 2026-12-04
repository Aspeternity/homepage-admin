import React from 'react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  size = 'sm',
}: SegmentedControlProps<T>) {
  return (
    <div className="inline-flex items-center p-0.5 rounded-lg bg-surface-2 border border-line gap-0.5">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-all ${
              size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-3.5 py-2 text-sm'
            } ${
              active
                ? 'bg-surface text-ink shadow-xs border border-line/80'
                : 'text-muted hover:text-ink border border-transparent'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full tabular ${
                  active ? 'bg-accent-soft text-accent' : 'bg-surface/60 text-subtle'
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
