import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { Button, cn, IconButton, Input, type IconType } from './core';

/* ───────────────────────── overlay plumbing ───────────────────────── */

let openOverlays = 0;

function useOverlay(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    openOverlays += 1;
    const depth = openOverlays;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && depth === openOverlays) {
        e.stopPropagation();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      openOverlays -= 1;
      if (openOverlays === 0) document.body.style.overflow = prev;
    };
  }, [open]);
}

function Portal({ children }: { children: React.ReactNode }) {
  return createPortal(children, document.body);
}

/* ───────────────────────── Modal ───────────────────────── */

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: IconType;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  footer?: React.ReactNode;
  children?: React.ReactNode;
  flush?: boolean;
  dismissible?: boolean;
  className?: string;
}

export function Modal({ open, onClose, title, description, icon: Icon, size = 'md', footer, children, flush, dismissible = true, className }: ModalProps) {
  useOverlay(open, dismissible ? onClose : () => {});
  if (!open) return null;
  const width =
    size === 'sm' ? 'max-w-[500px]' : size === 'lg' ? 'max-w-3xl' : size === 'xl' ? 'max-w-5xl' : size === 'full' ? 'max-w-[min(1400px,96vw)]' : 'max-w-[640px]';
  return (
    <Portal>
      <div className="fixed inset-0 z-[85] flex items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto" role="dialog" aria-modal="true">
        <div
          className="fixed inset-0 bg-black/35 backdrop-blur-[2px] animate-veil"
          onMouseDown={(e) => {
            if (dismissible && e.target === e.currentTarget) onClose();
          }}
        />
        <div
          className={cn(
            'relative w-full bg-raised border border-line rounded-[22px] shadow-overlay flex flex-col max-h-[calc(100vh-24px)] sm:max-h-[min(88vh,920px)] animate-pop overflow-hidden',
            width,
            className
          )}
        >
          {(title || dismissible) && (
            <header className="flex items-start gap-3 px-6 pt-5 pb-4 border-b border-line shrink-0">
              {Icon && (
                <span className="mt-0.5 grid place-items-center size-9 rounded-xl bg-accent-soft text-accent shrink-0">
                  <Icon className="size-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                {title && <h2 className="text-[19px] font-bold text-fg leading-snug">{title}</h2>}
                {description && <p className="hint text-[14.5px] text-dim mt-1 leading-relaxed">{description}</p>}
              </div>
              {dismissible && <IconButton icon={X} label="关闭" size="sm" onClick={onClose} className="-mr-1.5 -mt-0.5" />}
            </header>
          )}
          <div className={cn('flex-1 min-h-0 overflow-y-auto', !flush && 'px-6 py-5')}>{children}</div>
          {footer && <footer className="flex flex-wrap items-center justify-end gap-2.5 px-6 py-4 border-t border-line bg-sunken/35 rounded-b-[22px] shrink-0">{footer}</footer>}
        </div>
      </div>
    </Portal>
  );
}

/* ───────────────────────── Sheet (unified centered config dialog) ───────────────────────── */

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  width?: 'sm' | 'md' | 'lg' | 'xl';
  children?: React.ReactNode;
  flush?: boolean;
}

export function Sheet({ open, onClose, title, description, eyebrow, headerActions, footer, width = 'md', children, flush }: SheetProps) {
  useOverlay(open, onClose);
  if (!open) return null;
  const w =
    width === 'sm'
      ? 'max-w-[600px]'
      : width === 'lg'
        ? 'max-w-[900px]'
        : width === 'xl'
          ? 'max-w-[1080px]'
          : 'max-w-[740px]';
  return (
    <Portal>
      <div className="fixed inset-0 z-[75] flex items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto" role="dialog" aria-modal="true">
        <div
          className="fixed inset-0 bg-black/35 backdrop-blur-[2px] animate-veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        />
        <div className={cn('relative w-full bg-raised border border-line rounded-[22px] shadow-overlay flex flex-col max-h-[calc(100vh-24px)] sm:max-h-[min(88vh,920px)] animate-pop overflow-hidden', w)}>
          <header className="flex items-start gap-3 px-6 pt-5 pb-4 border-b border-line shrink-0">
            <div className="min-w-0 flex-1">
              {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
              {title && <h2 className="text-[19px] font-bold text-fg leading-snug truncate">{title}</h2>}
              {description && <p className="hint text-[14.5px] text-dim mt-1 leading-relaxed">{description}</p>}
            </div>
            {headerActions}
            <IconButton icon={X} label="关闭" size="sm" onClick={onClose} className="-mr-1.5 -mt-0.5" />
          </header>
          <div className={cn('flex-1 min-h-0 overflow-y-auto', !flush && 'px-6 py-5')}>{children}</div>
          {footer && <footer className="flex flex-wrap items-center gap-2.5 px-6 py-4 border-t border-line bg-sunken/35 rounded-b-[22px] shrink-0">{footer}</footer>}
        </div>
      </div>
    </Portal>
  );
}

/* ───────────────────────── Confirm (imperative) ───────────────────────── */

export interface ConfirmOptions {
  title: React.ReactNode;
  message?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  requireText?: string;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn>(async () => false);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [typed, setTyped] = useState('');

  const confirm = useCallback<ConfirmFn>((opts) => {
    return new Promise<boolean>((resolve) => {
      setTyped('');
      setState({ ...opts, resolve });
    });
  }, []);

  const finish = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };

  const canConfirm = !state?.requireText || typed.trim() === state.requireText;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => finish(false)}
        size="sm"
        title={state?.title}
        icon={state?.danger ? AlertTriangle : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => finish(false)}>
              {state?.cancelText || '取消'}
            </Button>
            <Button variant={state?.danger ? 'danger' : 'primary'} disabled={!canConfirm} onClick={() => finish(true)} autoFocus={!state?.requireText}>
              {state?.confirmText || '确认'}
            </Button>
          </>
        }
      >
        {state?.message && <div className="rich text-[15px] text-dim leading-relaxed">{state.message}</div>}
        {state?.requireText && (
          <div className="mt-4 space-y-2">
            <div className="text-[14px] text-dim">
              输入 <code className="font-mono text-fg bg-sunken border border-line rounded-md px-1.5 py-0.5">{state.requireText}</code> 以确认
            </div>
            <Input
              autoFocus
              value={typed}
              placeholder={state.requireText}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canConfirm) finish(true);
              }}
            />
          </div>
        )}
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  return useContext(ConfirmContext);
}

/* ───────────────────────── Dropdown menu ───────────────────────── */

export interface MenuItem {
  label: React.ReactNode;
  icon?: IconType;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  hint?: React.ReactNode;
}

export function Menu({
  trigger,
  items,
  align = 'end',
  width = 216,
}: {
  trigger: (props: { onClick: () => void; open: boolean }) => React.ReactNode;
  items: MenuItem[];
  align?: 'start' | 'end';
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; flipped: boolean }>({ top: 0, left: 0, flipped: false });

  const updatePosition = useCallback(() => {
    const anchor = triggerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const menuEl = menuRef.current;
    const menuH = menuEl ? menuEl.offsetHeight : items.length * 40 + 16;
    const menuW = menuEl ? menuEl.offsetWidth : width;
    const gap = 6;

    const spaceBelow = window.innerHeight - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const flipped = spaceBelow < menuH && spaceAbove > spaceBelow;
    const top = flipped
      ? Math.max(8, rect.top - menuH - gap)
      : Math.min(window.innerHeight - menuH - 8, rect.bottom + gap);

    const rawLeft = align === 'end' ? rect.right - menuW : rect.left;
    const left = Math.max(8, Math.min(rawLeft, window.innerWidth - menuW - 8));
    setPos({ top, left, flipped });
  }, [align, items.length, width]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  return (
    <div ref={triggerRef} className="relative inline-flex">
      {trigger({ onClick: () => setOpen((v) => !v), open })}
      {open && (
        <Portal>
          <div
            ref={menuRef}
            role="menu"
            style={{ position: 'fixed', top: pos.top, left: pos.left, width }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'z-[95] bg-raised border border-line rounded-xl shadow-overlay p-1.5 animate-pop max-h-[calc(100vh-16px)] overflow-y-auto',
              pos.flipped ? 'origin-bottom' : 'origin-top'
            )}
          >
            {items.map((it, i) => {
              const Icon = it.icon;
              return (
                <React.Fragment key={i}>
                  {it.separator && <div className="my-1 h-px bg-line" />}
                  <button
                    type="button"
                    role="menuitem"
                    disabled={it.disabled}
                    onClick={() => {
                      setOpen(false);
                      it.onSelect?.();
                    }}
                    className={cn(
                      'w-full flex items-center gap-2.5 h-10 px-3 rounded-lg text-left text-[14.5px] cursor-pointer transition-colors disabled:opacity-40 [&_svg]:size-4',
                      it.danger ? 'text-bad hover:bg-bad/8' : 'text-fg hover:bg-hover'
                    )}
                  >
                    {Icon ? <Icon /> : <span className="w-4" />}
                    <span className="flex-1 truncate">{it.label}</span>
                    {it.hint && <span className="text-[12.5px] text-faint">{it.hint}</span>}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </Portal>
      )}
    </div>
  );
}

/* ───────────────────────── Popover (portaled, never clipped) ───────────────────────── */

export function Popover({
  open,
  onClose,
  anchor,
  children,
  align = 'start',
  className,
}: {
  open: boolean;
  onClose: () => void;
  anchor: React.ReactNode;
  children: React.ReactNode;
  align?: 'start' | 'end';
  className?: string;
}) {
  const triggerRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; flipped: boolean }>({ top: 0, left: 0, flipped: false });

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popEl = popRef.current;
    const popH = popEl ? popEl.offsetHeight : 320;
    const popW = popEl ? popEl.offsetWidth : 440;
    const gap = 8;

    const spaceBelow = window.innerHeight - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const flipped = spaceBelow < popH && spaceAbove > spaceBelow;
    const top = flipped
      ? Math.max(8, rect.top - popH - gap)
      : Math.min(window.innerHeight - popH - 8, rect.bottom + gap);

    const rawLeft = align === 'end' ? rect.right - popW : rect.left;
    const left = Math.max(8, Math.min(rawLeft, window.innerWidth - popW - 8));
    setPos({ top, left, flipped });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popRef.current?.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onResize = () => updatePosition();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open, onClose, updatePosition]);

  return (
    <div ref={triggerRef} className="relative">
      {anchor}
      {open && (
        <Portal>
          <div
            ref={popRef}
            style={{ position: 'fixed', top: pos.top, left: pos.left }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'z-[95] bg-raised border border-line rounded-2xl shadow-overlay animate-pop',
              pos.flipped ? 'origin-bottom' : 'origin-top',
              className
            )}
          >
            {children}
          </div>
        </Portal>
      )}
    </div>
  );
}
