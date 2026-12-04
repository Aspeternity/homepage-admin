import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  requireText?: string;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = '确认',
  danger = true,
  requireText,
  loading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('');

  if (!open) return null;

  const canConfirm = !requireText || typed.trim() === requireText;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-xs anim-fade"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            setTyped('');
            onClose();
          }
        }}
      />
      <div className="relative z-10 w-full max-w-md glass-panel rounded-2xl p-5 space-y-4 anim-scale">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {danger && (
              <span className="w-8 h-8 rounded-lg bg-danger/10 text-danger grid place-items-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </span>
            )}
            <h3 className="text-base font-semibold text-ink">{title}</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setTyped('');
              onClose();
            }}
            className="p-1 rounded text-muted hover:text-ink hover:bg-surface-2"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-muted leading-relaxed">{description}</p>

        {requireText && (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-muted">
              请输入 <code className="px-1.5 py-0.5 rounded bg-surface-2 text-ink">{requireText}</code> 以确认
            </span>
            <input
              className="input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requireText}
              autoFocus
            />
          </label>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setTyped('');
              onClose();
            }}
          >
            取消
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            disabled={!canConfirm || loading}
            onClick={() => {
              setTyped('');
              onConfirm();
            }}
          >
            {loading ? '处理中…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
