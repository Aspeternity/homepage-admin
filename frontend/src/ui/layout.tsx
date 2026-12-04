import React from 'react';
import { AlertTriangle, CheckCircle2, Info, OctagonAlert, Search, X } from 'lucide-react';
import { cn, type IconType, type Tone } from './core';

/* ───────────────────────── Page scaffolding ───────────────────────── */

export function Page({
  children,
  width = 'default',
  className,
}: {
  children: React.ReactNode;
  width?: 'narrow' | 'default' | 'wide' | 'full';
  className?: string;
}) {
  const max =
    width === 'narrow'
      ? 'max-w-[1080px]'
      : width === 'wide'
        ? 'max-w-[1800px]'
        : width === 'full'
          ? 'max-w-none'
          : 'max-w-[1520px]';
  return (
    <div className={cn('mx-auto w-full px-5 sm:px-8 lg:px-12 py-8 lg:py-10 animate-rise', max, className)}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  meta,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-7', className)}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h1 className="text-[28px] sm:text-[32px] leading-tight font-bold tracking-[-0.02em] text-fg">{title}</h1>
        {description && <p className="hint mt-2 text-[15.5px] text-dim max-w-2xl leading-relaxed">{description}</p>}
        {meta && <div className="mt-2.5 flex flex-wrap items-center gap-2.5 text-[14px] text-dim">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
}

/* ───────────────────────── Panel (Soft Rounded Card) ───────────────────────── */

export function Panel({
  title,
  description,
  icon: Icon,
  actions,
  footer,
  children,
  padded = true,
  className,
  bodyClassName,
  id,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: IconType;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  padded?: boolean;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        'bg-raised border border-line rounded-2xl shadow-card min-w-0',
        id && 'scroll-mt-[calc(var(--shell-h,64px)+24px)]',
        className
      )}
    >
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-line/80">
          <div className="flex items-start gap-2.5 min-w-0">
            {Icon && <Icon className="size-[18px] mt-0.5 text-accent shrink-0" />}
            <div className="min-w-0">
              {title && <h2 className="text-[18px] font-semibold text-fg leading-snug">{title}</h2>}
              {description && <p className="hint text-[14.5px] text-dim mt-0.5 leading-relaxed">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      {children !== undefined && <div className={cn(padded && 'p-6', bodyClassName)}>{children}</div>}
      {footer && (
        <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-line/80 bg-sunken/35 rounded-b-2xl">
          {footer}
        </div>
      )}
    </section>
  );
}

/* ───────────────────────── Feedback ───────────────────────── */

const CALLOUT_ICON: Record<Tone, IconType> = {
  neutral: Info,
  accent: Info,
  info: Info,
  ok: CheckCircle2,
  warn: AlertTriangle,
  bad: OctagonAlert,
};
const CALLOUT_CLS: Record<Tone, string> = {
  neutral: 'border-line bg-sunken/70 text-dim [--ct:var(--c-faint)]',
  accent: 'border-accent/25 bg-accent-soft text-fg [--ct:var(--c-accent)]',
  info: 'border-info/25 bg-info/[0.07] text-fg [--ct:var(--c-info)]',
  ok: 'border-ok/25 bg-ok/[0.08] text-fg [--ct:var(--c-ok)]',
  warn: 'border-warn/30 bg-warn/[0.09] text-fg [--ct:var(--c-warn)]',
  bad: 'border-bad/30 bg-bad/[0.07] text-fg [--ct:var(--c-bad)]',
};

export function Callout({
  tone = 'info',
  title,
  children,
  action,
  icon,
  className,
}: {
  tone?: Tone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  icon?: IconType;
  className?: string;
}) {
  const Icon = icon || CALLOUT_ICON[tone];
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border px-4 py-3', CALLOUT_CLS[tone], className)}>
      <Icon className="size-4 mt-0.5 shrink-0 text-[var(--ct)]" />
      <div className="min-w-0 flex-1 text-[15px] leading-relaxed">
        {title && <div className="font-semibold text-fg">{title}</div>}
        {children && <div className={cn('rich text-dim', title && 'mt-0.5')}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon?: IconType;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center border border-dashed border-line-2 rounded-2xl bg-raised/60',
        compact ? 'px-5 py-9' : 'px-6 py-16',
        className
      )}
    >
      {Icon && (
        <div className="mb-3.5 grid place-items-center size-11 rounded-2xl bg-accent-soft text-accent">
          <Icon className="size-5" />
        </div>
      )}
      <div className="text-[17.5px] font-semibold text-fg">{title}</div>
      {description && <div className="hint mt-2 text-[15px] text-dim max-w-md leading-relaxed">{description}</div>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label = '正在加载…', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-2.5 py-20 text-[13.5px] text-faint', className)}>
      <span className="flex gap-1">
        <span className="size-1.5 rounded-full bg-accent animate-bounce [animation-delay:-0.2s]" />
        <span className="size-1.5 rounded-full bg-accent animate-bounce [animation-delay:-0.1s]" />
        <span className="size-1.5 rounded-full bg-accent animate-bounce" />
      </span>
      {label}
    </div>
  );
}

/* ───────────────────────── Data display (SeekBell KPI Card) ───────────────────────── */

export function Stat({
  label,
  value,
  hint,
  tone,
  icon: Icon,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: Tone;
  icon?: IconType;
  className?: string;
}) {
  const valueColor =
    tone === 'ok'
      ? 'text-ok'
      : tone === 'warn'
        ? 'text-warn'
        : tone === 'bad'
          ? 'text-bad'
          : tone === 'accent'
            ? 'text-accent'
            : tone === 'info'
              ? 'text-info'
              : 'text-fg';
  return (
    <div className={cn('bg-raised border border-line rounded-2xl shadow-card px-5 py-4 min-w-0', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[14.5px] font-medium text-dim truncate">{label}</span>
        {Icon && <Icon className="size-4 text-faint shrink-0" />}
      </div>
      <div className={cn('mt-2.5 text-[28px] font-bold tabular-nums leading-none tracking-tight truncate', valueColor)}>
        {value}
      </div>
      {hint && <div className="mt-2 text-[13.5px] text-faint truncate">{hint}</div>}
    </div>
  );
}

export function DescriptionList({ items, className }: { items: { label: React.ReactNode; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-[minmax(90px,max-content)_1fr] gap-x-5 gap-y-2.5 text-[15px]', className)}>
      {items.map((it, i) => (
        <React.Fragment key={i}>
          <dt className="text-faint">{it.label}</dt>
          <dd className="text-fg min-w-0 break-words">{it.value}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

/* ───────────────────────── Navigation-ish ───────────────────────── */

export interface TabItem<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: IconType;
  count?: number;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className,
  trailing,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <div className={cn('flex items-center gap-1.5 overflow-x-auto pb-1', className)} role="tablist">
      {items.map((it) => {
        const active = it.value === value;
        const Icon = it.icon;
        return (
          <button
            key={it.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.value)}
            className={cn(
              'inline-flex items-center gap-2 h-11 px-4 rounded-xl text-[15.5px] font-medium whitespace-nowrap cursor-pointer transition-all [&_svg]:size-[18px]',
              active
                ? 'bg-accent-soft text-accent font-semibold'
                : 'text-dim hover:text-fg hover:bg-hover'
            )}
          >
            {Icon && <Icon />}
            {it.label}
            {it.count !== undefined && (
              <span
                className={cn(
                  'font-mono text-[12.5px] px-2 py-0.5 rounded-full leading-none',
                  active ? 'bg-accent/15 text-accent' : 'bg-sunken text-faint'
                )}
              >
                {it.count}
              </span>
            )}
          </button>
        );
      })}
      {trailing && <div className="ml-auto pl-2 shrink-0">{trailing}</div>}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = '搜索…',
  className,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className={cn('relative flex items-center', className)}>
      <Search className="absolute left-3 size-4 text-faint pointer-events-none" />
      <input
        className="field-control pl-9 pr-9"
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          aria-label="清除"
          onClick={() => onChange('')}
          className="absolute right-1.5 size-7 grid place-items-center rounded-lg text-faint hover:text-fg hover:bg-hover cursor-pointer"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function Toolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-2.5 mb-5', className)}>{children}</div>;
}

export function SectionTitle({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-2 mb-3', className)}>
      <h3 className="text-[14.5px] font-semibold text-dim">{children}</h3>
      {action}
    </div>
  );
}
