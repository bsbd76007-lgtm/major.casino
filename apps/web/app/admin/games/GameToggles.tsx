'use client';

import { useState } from 'react';

import { GAME_ICONS } from '@/components/icons';
import { adminJson } from '@/lib/adminClient';
import { ApiError } from '@/lib/api';
import { CATALOGUE } from '@/lib/gameCatalogue';
import { refreshHiddenGames } from '@/lib/hiddenGames';
import en from '@/locales/en.json';

export function GameToggles({ initial }: { initial: string[] }) {
  const [hidden, setHidden] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const change = async (engine: string, name: string, visible: boolean) => {
    setBusy(engine);
    setMessage(null);
    try {
      await adminJson(`/api/admin/games/${engine}`, { method: 'PUT', body: JSON.stringify({ visible }) });
      setHidden((prev) => (visible ? prev.filter((item) => item !== engine) : [...prev, engine]));
      setMessage(visible ? `${name} is back on the site.` : `${name} is off the site.`);
      void refreshHiddenGames();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Could not reach the admin API.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="metric">
      <p role="status" style={{ minHeight: 20, marginTop: 0 }}>
        {message}
      </p>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {CATALOGUE.map(({ slug, engine }) => {
          const Icon = GAME_ICONS[slug];
          const name = en.games[slug].name;
          const off = hidden.includes(engine);
          return (
            <li
              key={slug}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 0',
                borderTop: '1px solid var(--mj-line)',
              }}
            >
              <span style={{ display: 'flex', opacity: off ? 0.4 : 1 }}>
                <Icon size={32} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block' }}>{name}</b>
                <small style={{ color: 'var(--mj-muted)' }}>{off ? 'Off the site' : 'On the site'}</small>
              </span>
              <button
                type="button"
                className={off ? 'dash__cta' : 'dash__btn'}
                disabled={busy !== null}
                aria-label={off ? `Add ${name} back` : `Remove ${name}`}
                onClick={() => void change(engine, name, off)}
              >
                {busy === engine ? 'Saving…' : off ? 'Add back' : 'Remove'}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
