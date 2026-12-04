import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface SlideOverProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  widthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function SlideOver({
  open,
  title,
  subtitle,
  onClose,
  widthClass = 'max-w-2xl',
  footer,
  children,
}: SlideOverProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs anim-fade"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      />
      <div
        className={`relative z-10 w-full ${widthClass} h-full glass-panel border-y-0 border-r-0 flex flex-col anim-slide-right`}
      >
        <header className="px-6 py-4 border-b border-line flex items-start justify-between gap-3 shrink-0 bg-surface-2/30">
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-semibold text-ink tracking-tight truncate">{title}</h2>
            {subtitle && <p className="text-xs text-muted mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2 transition-colors shrink-0"
            aria-label="关闭抽屉"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">{children}</div>

        {footer && (
          <footer className="px-6 py-3.5 border-t border-line bg-surface-2/40 flex items-center justify-between gap-2 shrink-0">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
