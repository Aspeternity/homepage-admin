import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, Info, OctagonAlert, RotateCcw, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Button, cn } from '@/ui';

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
      await apiFetch(`/backups/${encodeURIComponent(item.undoBackupId)}/restore`, { method: 'POST', body: {} });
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
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[100] flex flex-col-reverse items-center gap-2 w-[min(460px,calc(100vw-24px))] pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((item) => {
          const Icon = item.kind === 'success' ? CheckCircle2 : item.kind === 'error' ? OctagonAlert : Info;
          return (
            <div
              key={item.id}
              className="pointer-events-auto w-full flex items-center gap-3 pl-4 pr-2 py-2 min-h-12 rounded-2xl bg-raised border border-line-2 text-fg shadow-overlay animate-rise"
            >
              <Icon
                className={cn(
                  'size-4 shrink-0',
                  item.kind === 'success' ? 'text-ok' : item.kind === 'error' ? 'text-bad' : 'text-info'
                )}
              />
              <span className="flex-1 text-[13.5px] leading-snug">{item.message}</span>
              {item.undoBackupId && (
                <Button
                  size="sm"
                  variant="primary"
                  icon={RotateCcw}
                  loading={undoingId === item.id}
                  onClick={() => handleUndo(item)}
                >
                  撤销
                </Button>
              )}
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="关闭通知"
                className="size-7 grid place-items-center rounded-lg text-faint hover:text-fg hover:bg-hover cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
