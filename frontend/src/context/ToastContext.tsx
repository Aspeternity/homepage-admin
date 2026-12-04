import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, RotateCcw, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export interface ToastItem {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
  undoBackupId?: string | null;
  onUndoSuccess?: () => void;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue>({ pushToast: () => {} });

let seq = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [undoingId, setUndoingId] = useState<number | null>(null);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = seq++;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const duration = toast.undoBackupId ? 8500 : toast.kind === 'error' ? 6000 : 3800;
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss]
  );

  const handleUndo = async (item: ToastItem) => {
    if (!item.undoBackupId || undoingId !== null) return;
    setUndoingId(item.id);
    try {
      await apiFetch(`/backups/${encodeURIComponent(item.undoBackupId)}/restore`, {
        method: 'POST',
        body: {},
      });
      dismiss(item.id);
      item.onUndoSuccess?.();
      pushToast({ kind: 'success', message: '已撤销刚才的操作并恢复配置。' });
    } catch (err: any) {
      pushToast({ kind: 'error', message: err?.message || '撤销失败，请前往备份中心手动恢复。' });
    } finally {
      setUndoingId(null);
    }
  };

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        className="fixed top-4 right-4 z-[90] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            className="pointer-events-auto glass-panel rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-sm anim-toast"
          >
            {item.kind === 'success' && <CheckCircle2 className="w-4 h-4 text-ok shrink-0" />}
            {item.kind === 'error' && <AlertCircle className="w-4 h-4 text-danger shrink-0" />}
            {item.kind === 'info' && <Info className="w-4 h-4 text-accent shrink-0" />}
            <span className="flex-1 text-ink text-[13px] leading-snug">{item.message}</span>
            {item.undoBackupId && (
              <button
                type="button"
                className="btn btn-sm btn-secondary shrink-0"
                disabled={undoingId === item.id}
                onClick={() => handleUndo(item)}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {undoingId === item.id ? '撤销中…' : '撤销'}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="p-1 rounded-md text-muted hover:text-ink hover:bg-surface-2"
              aria-label="关闭通知"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
