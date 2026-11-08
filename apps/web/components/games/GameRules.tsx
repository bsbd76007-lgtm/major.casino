'use client';

import { useState } from 'react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-game-rules-styles';
const CSS = `
.grules { position: relative; margin-left: auto; align-self: center; }
.grules + .sndt { margin-left: 0; }
.grules__btn { width: 32px; height: 32px; padding: 0; font: inherit; font-size: 15px; font-weight: 800;
  color: var(--mj-muted); background: var(--mj-panel-2); border: 1px solid var(--mj-line);
  border-radius: var(--mj-r); cursor: pointer; }
.grules__btn:hover { color: var(--mj-text); }
.grules__panel { position: absolute; top: 40px; right: 0; z-index: 30; width: min(340px, 82vw); padding: 12px 16px;
  background: var(--mj-panel); border: 1px solid var(--mj-line-2); border-radius: var(--mj-r-lg); }
.grules__panel ul { margin: 0 0 8px; padding-left: 16px; }
.grules__panel li { margin-bottom: 6px; font-size: 13px; line-height: 1.55; color: var(--mj-muted); }
.grules__close { padding: 4px 8px; font: inherit; font-size: 12px; color: var(--mj-text);
  background: var(--mj-hover); border: 0; border-radius: var(--mj-r); cursor: pointer; }
`;

export function GameRules({ lines }: { lines: readonly string[] }) {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <span className="grules">
      <button
        type="button"
        className="grules__btn"
        aria-expanded={open}
        aria-label={t('rules_ui.open')}
        title={t('rules_ui.open')}
        onClick={() => setOpen((v) => !v)}
      >
        ?
      </button>
      {open && (
        <div className="grules__panel">
          <ul>
            {lines.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
          <button type="button" className="grules__close" onClick={() => setOpen(false)}>
            {t('rules_ui.close')}
          </button>
        </div>
      )}
    </span>
  );
}

export default GameRules;
