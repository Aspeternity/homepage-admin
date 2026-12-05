import React, { createContext, useCallback, useContext, useState } from 'react';
import { Info, OctagonAlert, X } from 'lucide-react';
import { cn } from '@/ui';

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

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      // Silence routine success popups; only surface errors and actionable info notices.
      if (toast.kind === 'success') return;
      const id = seq++;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const duration = toast.kind === 'error' ? 6000 : 3800;
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[100] flex flex-col-reverse items-center gap-2 w-[min(460px,calc(100vw-24px))] pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((item) => {
          const Icon = item.kind === 'error' ? OctagonAlert : Info;
          return (
            <div
              key={item.id}
              className="pointer-events-auto w-full flex items-center gap-3 pl-4 pr-2 py-2 min-h-12 rounded-2xl bg-raised border border-line-2 text-fg shadow-overlay animate-rise"
            >
              <Icon
                className={cn(
                  'size-4 shrink-0',
                  item.kind === 'error' ? 'text-bad' : 'text-info'
                )}
              />
              <span className="flex-1 text-[13.5px] leading-snug">{item.message}</span>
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
