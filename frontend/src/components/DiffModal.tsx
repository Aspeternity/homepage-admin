import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface DiffModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  diff: string;
  changed?: boolean;
  loading?: boolean;
  confirmLabel?: string;
  onConfirm?: () => void;
  onClose: () => void;
}

export function DiffModal({
  open,
  title,
  subtitle = '敏感字段已掩码，不会展示真实 Token 或密码。',
  diff,
  changed = true,
  loading = false,
  confirmLabel = '确认保存',
  onConfirm,
  onClose,
}: DiffModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const lines = (diff || '无实际变化。').split('\n');

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs anim-fade"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      />
      <div className="relative z-10 w-full max-w-3xl max-h-[85vh] glass-panel rounded-2xl flex flex-col overflow-hidden anim-scale">
        <header className="px-5 py-3.5 border-b border-line flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-ink">{title}</h3>
            <p className="text-xs text-muted mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-2"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-auto bg-surface-2/60 p-4 font-mono text-xs leading-relaxed">
          {lines.map((line, idx) => {
            let cls = 'text-ink';
            if (line.startsWith('+') && !line.startsWith('+++')) {
              cls = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
            } else if (line.startsWith('-') && !line.startsWith('---')) {
              cls = 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
            } else if (line.startsWith('@@')) {
              cls = 'text-accent font-semibold';
            } else if (line.startsWith('---') || line.startsWith('+++')) {
              cls = 'text-muted font-semibold';
            }
            return (
              <div key={idx} className={`px-2 py-0.5 whitespace-pre-wrap break-all rounded-xs ${cls}`}>
                {line || ' '}
              </div>
            );
          })}
        </div>

        <footer className="px-5 py-3 border-t border-line flex items-center justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {onConfirm ? '继续编辑' : '关闭'}
          </button>
          {onConfirm && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={loading || !changed}
              onClick={onConfirm}
            >
              {loading ? '保存中…' : confirmLabel}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
