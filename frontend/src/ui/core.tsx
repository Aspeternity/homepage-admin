import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

export type IconType = React.ComponentType<{ className?: string; strokeWidth?: number }>;

export function cn(...parts: (string | false | null | undefined | 0 | 0n)[]) {
  return parts.filter(Boolean).join(' ');
}

/* ───────────────────────── Button ───────────────────────── */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline-danger';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

const BTN_BASE =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-medium select-none cursor-pointer ' +
  'transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none ' +
  'border rounded-[10px]';

const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-accent border-accent text-on-accent hover:bg-accent-strong hover:border-accent-strong shadow-xs',
  secondary: 'bg-raised border-line-2 text-fg hover:border-faint hover:bg-sunken/70',
  ghost: 'bg-transparent border-transparent text-dim hover:text-fg hover:bg-hover',
  danger: 'bg-bad border-bad text-white hover:brightness-105 shadow-xs',
  'outline-danger': 'bg-raised border-bad/35 text-bad hover:bg-bad/8 hover:border-bad/60',
};

const BTN_SIZE: Record<ButtonSize, string> = {
  xs: 'h-8 px-3 text-[13.5px] rounded-lg [&_svg]:size-3.5',
  sm: 'h-10 px-4 text-[14.5px] rounded-xl [&_svg]:size-4',
  md: 'h-11 px-5 text-[15px] rounded-xl [&_svg]:size-[18px]',
  lg: 'h-12 px-6 text-[16px] rounded-xl [&_svg]:size-5',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconType;
  iconRight?: IconType;
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, loading, block, className, children, type = 'button', disabled, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(BTN_BASE, BTN_VARIANT[variant], BTN_SIZE[size], block && 'w-full', className)}
      {...rest}
    >
      {loading ? <Loader2 className="animate-spin" /> : Icon ? <Icon /> : null}
      {children}
      {IconRight && !loading ? <IconRight /> : null}
    </button>
  );
});

export interface LinkButtonProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconType;
  iconRight?: IconType;
}

export function LinkButton({ variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, className, children, ...rest }: LinkButtonProps) {
  return (
    <a className={cn(BTN_BASE, BTN_VARIANT[variant], BTN_SIZE[size], className)} {...rest}>
      {Icon ? <Icon /> : null}
      {children}
      {IconRight ? <IconRight /> : null}
    </a>
  );
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconType;
  label: string;
  size?: 'xs' | 'sm' | 'md';
  tone?: 'default' | 'danger' | 'accent';
  active?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, size = 'md', tone = 'default', active, className, type = 'button', ...rest },
  ref
) {
  const sz = size === 'xs' ? 'size-8 [&_svg]:size-4' : size === 'sm' ? 'size-9 [&_svg]:size-[18px]' : 'size-10 [&_svg]:size-5';
  const toneCls =
    tone === 'danger'
      ? 'text-dim hover:text-bad hover:bg-bad/10'
      : tone === 'accent'
        ? 'text-accent hover:bg-accent-soft'
        : 'text-dim hover:text-fg hover:bg-hover';
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-grid place-items-center rounded-lg shrink-0 cursor-pointer transition-colors disabled:opacity-40 disabled:pointer-events-none',
        sz,
        toneCls,
        active && 'bg-hover text-fg',
        className
      )}
      {...rest}
    >
      <Icon />
    </button>
  );
});

/* ───────────────────────── Form controls ───────────────────────── */

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  icon?: IconType;
  mono?: boolean;
  suffix?: React.ReactNode;
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { icon: Icon, mono, suffix, invalid, className, ...rest },
  ref
) {
  if (!Icon && !suffix) {
    return <input ref={ref} aria-invalid={invalid || undefined} className={cn('field-control', mono && 'font-mono text-[14.5px]', className)} {...rest} />;
  }
  return (
    <div className={cn('relative flex items-center', className)}>
      {Icon && <Icon className="absolute left-3.5 size-4 text-faint pointer-events-none" />}
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn('field-control', Icon && 'pl-10', suffix && 'pr-10', mono && 'font-mono text-[14.5px]')}
        {...rest}
      />
      {suffix && <div className="absolute right-1.5 flex items-center">{suffix}</div>}
    </div>
  );
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  mono?: boolean;
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { mono, invalid, className, rows = 4, ...rest },
  ref
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn('field-control', mono && 'font-mono text-[14.5px] leading-relaxed', className)}
      {...rest}
    />
  );
});

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  options?: (SelectOption | string)[];
  placeholder?: string;
  children?: React.ReactNode;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { options, placeholder, className, children, ...rest },
  ref
) {
  return (
    <select ref={ref} className={cn('field-control', className)} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options?.map((o) => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o;
        return (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        );
      })}
      {children}
    </select>
  );
});

export interface FieldProps {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  htmlFor?: string;
  inline?: boolean;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function Field({ label, hint, error, required, htmlFor, inline, aside, className, children }: FieldProps) {
  if (inline) {
    return (
      <div className={cn('flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-6 py-4', className)}>
        <div className="min-w-0 flex-1">
          {label && (
            <label htmlFor={htmlFor} className="block text-[16px] font-medium text-fg">
              {label}
              {required && <span className="text-accent ml-0.5">*</span>}
            </label>
          )}
          {hint && <div className="hint text-[14.5px] text-dim mt-0.5 leading-relaxed">{hint}</div>}
          {error && <div className="text-[14px] text-bad mt-1">{error}</div>}
        </div>
        <div className="shrink-0">{children}</div>
      </div>
    );
  }
  return (
    <div className={cn('flex flex-col gap-1.5 min-w-0', className)}>
      {(label || aside) && (
        <div className="flex items-baseline justify-between gap-2">
          {label && (
            <label htmlFor={htmlFor} className="text-[15px] font-medium text-fg/85">
              {label}
              {required && <span className="text-accent ml-0.5">*</span>}
            </label>
          )}
          {aside && <div className="text-[14px] text-faint">{aside}</div>}
        </div>
      )}
      {children}
      {error ? (
        <div className="text-[14px] text-bad">{error}</div>
      ) : hint ? (
        <div className="hint text-[14px] text-faint leading-relaxed">{hint}</div>
      ) : null}
    </div>
  );
}

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: React.ReactNode;
  description?: React.ReactNode;
  size?: 'sm' | 'md';
  id?: string;
  className?: string;
}

export function Switch({ checked, onChange, disabled, label, description, size = 'md', id, className }: SwitchProps) {
  const track = size === 'sm' ? 'w-8 h-[18px]' : 'w-10 h-[22px]';
  const knob = size === 'sm' ? 'size-3.5 data-[on=true]:translate-x-3.5' : 'size-[18px] data-[on=true]:translate-x-[18px]';
  const control = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex shrink-0 items-center rounded-full p-0.5 cursor-pointer transition-colors disabled:opacity-50',
        track,
        checked ? 'bg-accent' : 'bg-line-2'
      )}
    >
      <span
        data-on={checked}
        className={cn('block rounded-full bg-white shadow-sm transition-transform duration-150', knob)}
      />
    </button>
  );
  if (!label) return control;
  return (
    <label className={cn('flex items-start gap-3 cursor-pointer select-none', disabled && 'cursor-not-allowed', className)}>
      <span className="pt-0.5">{control}</span>
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-fg leading-snug">{label}</span>
        {description && <span className="hint block text-[13.5px] text-dim mt-0.5 leading-relaxed">{description}</span>}
      </span>
    </label>
  );
}

export interface CheckboxProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: React.ReactNode;
  disabled?: boolean;
  indeterminate?: boolean;
  className?: string;
}

export function Checkbox({ checked, onChange, label, disabled, indeterminate, className }: CheckboxProps) {
  return (
    <label className={cn('inline-flex items-center gap-2.5 cursor-pointer select-none text-[15px] text-fg', disabled && 'opacity-50 cursor-not-allowed', className)}>
      <input
        type="checkbox"
        className="size-4 rounded accent-[var(--c-accent)] cursor-pointer"
        checked={checked}
        disabled={disabled}
        ref={(el) => {
          if (el) el.indeterminate = !!indeterminate;
        }}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label && <span>{label}</span>}
    </label>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: IconType;
  title?: string;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  block,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: SegmentedOption<T>[];
  size?: 'sm' | 'md';
  block?: boolean;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      className={cn(
        'inline-flex items-stretch rounded-xl border border-line bg-sunken p-1 gap-0.5',
        block && 'flex w-full',
        className
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium cursor-pointer transition-all whitespace-nowrap',
              size === 'sm' ? 'h-9 px-3.5 text-[14.5px] [&_svg]:size-4' : 'h-10 px-4 text-[15px] [&_svg]:size-4',
              block && 'flex-1',
              active ? 'bg-raised text-fg shadow-xs' : 'text-dim hover:text-fg'
            )}
          >
            {Icon && <Icon />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ───────────────────────── Display ───────────────────────── */

export type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'bad' | 'info';

const TONE_BADGE: Record<Tone, string> = {
  neutral: 'text-dim bg-sunken border-line',
  accent: 'text-accent bg-accent-soft border-accent/20',
  ok: 'text-ok bg-ok/10 border-ok/20',
  warn: 'text-warn bg-warn/10 border-warn/25',
  bad: 'text-bad bg-bad/10 border-bad/25',
  info: 'text-info bg-info/10 border-info/20',
};

export function Badge({
  tone = 'neutral',
  mono,
  dot,
  icon: Icon,
  className,
  children,
  title,
}: {
  tone?: Tone;
  mono?: boolean;
  dot?: boolean;
  icon?: IconType;
  className?: string;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 h-7 px-3 rounded-full border text-[13px] font-medium whitespace-nowrap leading-none [&_svg]:size-3.5',
        mono && 'font-mono tracking-tight text-[12.5px]',
        TONE_BADGE[tone],
        className
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {Icon && <Icon />}
      {children}
    </span>
  );
}

export function StatusDot({ tone = 'neutral', pulse, className }: { tone?: Tone; pulse?: boolean; className?: string }) {
  const color =
    tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : tone === 'bad' ? 'bg-bad' : tone === 'info' ? 'bg-info' : tone === 'accent' ? 'bg-accent' : 'bg-faint';
  return (
    <span className={cn('relative inline-flex size-2 shrink-0', className)}>
      {pulse && <span className={cn('absolute inset-0 rounded-full opacity-55 animate-ping', color)} />}
      <span className={cn('relative inline-flex size-2 rounded-full', color)} />
    </span>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex items-center h-6 px-2 rounded-md border border-line-2 bg-raised font-mono text-[12px] text-dim leading-none',
        className
      )}
    >
      {children}
    </kbd>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('animate-spin size-4 text-accent', className)} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-2xl bg-sunken', className)} />;
}

export function Divider({ className, label }: { className?: string; label?: React.ReactNode }) {
  if (!label) return <div className={cn('h-px bg-line', className)} />;
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div className="h-px flex-1 bg-line" />
      <span className="eyebrow">{label}</span>
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}

export function Code({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <code className={cn('font-mono text-[0.9em] px-1.5 py-0.5 rounded-md bg-sunken border border-line text-fg', className)}>
      {children}
    </code>
  );
}
