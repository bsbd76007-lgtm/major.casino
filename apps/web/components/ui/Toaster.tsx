'use client';

import { useCallback, useEffect, useState } from 'react';

import { subscribeToToasts, type Toast } from '@/lib/toast';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-toaster-styles';

const CSS = `
.mj-toaster { position: fixed; z-index: 120; right: 18px; bottom: 18px;
  display: flex; flex-direction: column; gap: 10px; width: min(360px, calc(100vw - 36px));
  pointer-events: none; }
@media (max-width: 640px) {
  .mj-toaster { right: 12px; left: 12px; bottom: 84px; width: auto; }
}

.mj-toast { display: flex; align-items: flex-start; gap: 10px; padding: 8px 8px;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--mj-text);
  background: var(--mj-panel); border: var(--mj-edge); border-left-width: 3px;
  border-radius: var(--mj-r);
  pointer-events: auto; animation: mj-toast-in .26s cubic-bezier(.2,.9,.3,1) both; }
.mj-toast--success { border-left-color: var(--mj-accent); }
.mj-toast--error { border-left-color: #ef4444; }
.mj-toast--info { border-left-color: #5b8fb9; }
.mj-toast--out { animation: mj-toast-out .22s ease forwards; }

.mj-toast__icon { flex: 0 0 auto; width: 18px; height: 18px; margin-top: 1px;
  border-radius: var(--mj-r-pill); display: grid; place-items: center; font-size: 11px;
  font-weight: 900; color: #04120d; }
.mj-toast--success .mj-toast__icon { background: var(--mj-accent); }
.mj-toast--error .mj-toast__icon { background: #ef4444; color: #fff; }
.mj-toast--info .mj-toast__icon { background: #5b8fb9; }

.mj-toast__text { flex: 1 1 auto; min-width: 0; }
.mj-toast__close { flex: 0 0 auto; padding: 0 2px; font-size: 15px; line-height: 1;
  color: var(--mj-dim); background: none; border: 0; cursor: pointer; }
.mj-toast__close:hover { color: var(--mj-text); }
.mj-toast__close:focus-visible { outline: none; box-shadow: var(--mj-ring); }

@keyframes mj-toast-in {
  from { opacity: 0; transform: translateY(10px) scale(.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes mj-toast-out {
  to { opacity: 0; transform: translateY(6px) scale(.98); }
}

@media (prefers-reduced-motion: reduce) {
  .mj-toast, .mj-toast--out { animation: none; }
}
`;

const GLYPH: Record<Toast['tone'], string> = {
  success: '✓',
  error: '!',
  info: 'i',
};

export function Toaster() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  useEffect(
    () =>
      subscribeToToasts((toast) => {
        setToasts((current) => [...current.slice(-2), toast]);
      }),
    []
  );

  useEffect(() => {
    if (!toasts.length) return;
    const timers = toasts.map((toast) =>
      setTimeout(() => dismiss(toast.id), toast.duration)
    );
    return () => timers.forEach(clearTimeout);
  }, [toasts, dismiss]);

  if (!toasts.length) return null;

  return (
    <div className="mj-toaster" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`mj-toast mj-toast--${toast.tone}`}>
          <span className="mj-toast__icon" aria-hidden="true">
            {GLYPH[toast.tone]}
          </span>
          <span className="mj-toast__text">{toast.message}</span>
          <button
            type="button"
            className="mj-toast__close"
            aria-label={t('common.dismissNotification')}
            onClick={() => dismiss(toast.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export default Toaster;
