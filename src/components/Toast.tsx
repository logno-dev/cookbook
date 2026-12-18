import { createContext, useContext, createSignal, For, Show, ParentComponent, onCleanup } from "solid-js";
import { CircleCheck, CircleAlert, TriangleAlert, Info, X } from "lucide-solid";

export interface ToastOptions {
  message: string;
  type?: 'success' | 'error' | 'warning' | 'info';
  duration?: number; // milliseconds, 0 means don't auto-dismiss
  action?: { label: string; onClick: () => void };
}

interface Toast extends ToastOptions {
  id: string;
  timestamp: number;
}

interface ToastContextType {
  toast: (options: ToastOptions) => void;
  success: (message: string, options?: Omit<ToastOptions, 'type' | 'message'>) => void;
  error: (message: string, options?: Omit<ToastOptions, 'type' | 'message'>) => void;
  warning: (message: string, options?: Omit<ToastOptions, 'type' | 'message'>) => void;
  info: (message: string, options?: Omit<ToastOptions, 'type' | 'message'>) => void;
}

const ToastContext = createContext<ToastContextType>();

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within a ToastProvider");
  return context;
};

export const ToastProvider: ParentComponent = (props) => {
  const [toasts, setToasts] = createSignal<Toast[]>([]);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let counter = 0;

  const removeToast = (id: string) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    setToasts(prev => prev.filter(toast => toast.id !== id));
  };
  onCleanup(() => timers.forEach(timer => clearTimeout(timer)));

  const addToast = (options: ToastOptions) => {
    const toast: Toast = {
      id: `toast-${++counter}`, timestamp: Date.now(),
      type: 'info', duration: 5000, ...options,
    };
    setToasts(prev => [...prev, toast]);
    if (toast.duration && toast.duration > 0) {
      timers.set(toast.id, setTimeout(() => removeToast(toast.id), toast.duration));
    }
  };
  const success: ToastContextType['success'] = (message, options) => addToast({ ...options, message, type: 'success' });
  const error: ToastContextType['error'] = (message, options) => addToast({ ...options, message, type: 'error', duration: 0 });
  const warning: ToastContextType['warning'] = (message, options) => addToast({ ...options, message, type: 'warning' });
  const info: ToastContextType['info'] = (message, options) => addToast({ ...options, message, type: 'info' });

  const icon = (type: Toast['type']) => {
    switch (type) {
      case 'success': return <CircleCheck size={20} aria-hidden="true" />;
      case 'error': return <CircleAlert size={20} class="text-red-600 dark:text-red-400" aria-hidden="true" />;
      case 'warning': return <TriangleAlert size={20} class="text-amber-700 dark:text-amber-400" aria-hidden="true" />;
      default: return <Info size={20} aria-hidden="true" />;
    }
  };

  return (
    <ToastContext.Provider value={{ toast: addToast, success, error, warning, info }}>
      {props.children}
      <div class="toast-stack fixed z-[60] space-y-2">
        <For each={toasts()}>
          {toast => (
            <div class="toast-message" role={toast.type === 'error' ? 'alert' : 'status'} aria-atomic="true">
              <div class="shrink-0 pt-0.5">{icon(toast.type)}</div>
              <div class="min-w-0 flex-1">
                <p class="text-sm font-medium leading-6 break-words">{toast.message}</p>
                <Show when={toast.action}>
                  <button type="button" class="mt-2 text-sm font-medium underline underline-offset-4"
                    onClick={toast.action!.onClick}>{toast.action!.label}</button>
                </Show>
              </div>
              <button type="button" class="toast-close" aria-label="Dismiss notification" onClick={() => removeToast(toast.id)}>
                <X size={17} aria-hidden="true" />
              </button>
            </div>
          )}
        </For>
      </div>
    </ToastContext.Provider>
  );
};
