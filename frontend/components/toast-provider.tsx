'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  variant: ToastVariant;
  message: string;
}

interface ToastContextValue {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (variant: ToastVariant, message: string) => {
      const id = nextId.current++;
      setToasts((prev) => [...prev.slice(-3), { id, variant, message }]);
      const duration = variant === 'error' ? 6000 : 4000;
      window.setTimeout(() => {
        dismiss(id);
      }, duration);
    },
    [dismiss],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      success: (message: string) => push('success', message),
      error: (message: string) => push('error', message),
      info: (message: string) => push('info', message),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0 print:hidden"
      >
        {toasts.map((item) => {
          const styles =
            item.variant === 'success'
              ? 'border-[#14b8a6] bg-white text-[#082e49]'
              : item.variant === 'error'
                ? 'border-rose-400 bg-white text-rose-900'
                : 'border-[#0a3654]/40 bg-white text-[#082e49]';

          const badgeColor =
            item.variant === 'success'
              ? 'bg-[#14b8a6]/15 text-[#0f766e]'
              : item.variant === 'error'
                ? 'bg-rose-100 text-rose-700'
                : 'bg-[#e1f0f8] text-[#0a3654]';

          return (
            <div
              key={item.id}
              role={item.variant === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border-l-4 border px-3.5 py-3 shadow-lg ${styles}`}
            >
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${badgeColor}`}
              >
                {item.variant === 'success'
                  ? '✓'
                  : item.variant === 'error'
                    ? '!'
                    : 'i'}
              </span>
              <p className="flex-1 text-xs sm:text-sm font-medium leading-snug">
                {item.message}
              </p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="text-xs text-[#557a90] hover:text-[#082e49] cursor-pointer px-1"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
