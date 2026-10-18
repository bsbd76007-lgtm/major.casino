'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { GAME_ICONS } from '@/components/icons';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useSearch } from '@/components/providers/SearchProvider';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-header-search-styles';

const CSS = `
.hsearch { position: relative; display: flex; align-items: center; gap: 8px;
  flex: 1 1 360px; min-width: 0; max-width: 460px; margin-inline: auto; }
.hsearch__field { display: flex; align-items: center; gap: 8px; flex: 1 1 auto;
  min-width: 0; padding: 0 10px; background: var(--mj-sunken); border: 1px solid var(--mj-hairline);
  border-radius: var(--mj-r); box-shadow: var(--mj-input-inset);
  transition: border-color var(--mj-t), box-shadow var(--mj-t); }
.hsearch__field:focus-within { border-color: var(--mj-accent);
  box-shadow: var(--mj-input-inset), var(--mj-ring); }
.hsearch__icon { display: flex; color: var(--mj-muted); }
.hsearch__input { flex: 1 1 auto; min-width: 0; padding: 8px 0; font: inherit;
  font-size: 13px; color: var(--mj-text); background: transparent; border: 0;
  outline: none; }
.hsearch__input::placeholder { color: var(--mj-muted); }
.hsearch__input::-webkit-search-cancel-button { display: none; }
.hsearch__clear { display: flex; align-items: center; justify-content: center;
  width: 20px; height: 20px; padding: 0; color: var(--mj-muted);
  background: var(--mj-hover); border: 0; border-radius: 50%; cursor: pointer;
  transition: color var(--mj-t), background var(--mj-t); }
.hsearch__clear:hover { color: var(--mj-text); background: var(--mj-hover-2); }
.hsearch__clear:focus-visible { outline: none;
  box-shadow: 0 0 0 3px rgba(59, 124, 255, .35); }

.hsearch__menu { position: absolute; top: calc(100% + 8px); left: 0; right: 0;
  z-index: 60; max-height: 340px; overflow-y: auto; padding: 6px;
  background: var(--mj-panel); border: var(--mj-edge);
  border-radius: var(--mj-r-lg); }
.hsearch__option { display: flex; align-items: center; gap: 10px; width: 100%;
  padding: 8px 10px; font: inherit; font-size: 13px; font-weight: 600;
  text-align: start; color: var(--mj-muted); background: transparent; border: 0;
  border-radius: var(--mj-r); cursor: pointer;
  transition: background var(--mj-t), color var(--mj-t); }
.hsearch__option:hover,
.hsearch__option--active { color: var(--mj-text); background: var(--mj-hover); }
.hsearch__option-icon { display: grid; place-items: center; flex: 0 0 auto;
  width: 28px; height: 28px; background: var(--mj-panel-2); border-radius: var(--mj-r); }
.hsearch__option-slug { margin-inline-start: auto; font-size: 11px; font-weight: 500;
  color: var(--mj-dim); }
.hsearch__empty { padding: 10px 8px; font-size: 13px; text-align: center;
  color: var(--mj-muted); }

.hsearch__submit { flex: 0 0 auto; display: grid; place-items: center;
  width: 36px; height: 36px; padding: 0; color: var(--mj-muted); background: var(--mj-line);
  border: 1px solid var(--mj-line); border-radius: var(--mj-r-pill); cursor: pointer;
  transition: color var(--mj-t), background var(--mj-t), border-color var(--mj-t); }
.hsearch__submit:hover { color: var(--mj-text); background: var(--mj-line); border-color: var(--mj-line-2); }
.hsearch__submit:focus-visible { outline: none; box-shadow: var(--mj-ring); }

@media (max-width: 720px) { .hsearch { flex-basis: 180px; } }
@media (prefers-reduced-motion: reduce) {
  .hsearch__field, .hsearch__clear, .hsearch__option, .hsearch__submit { transition: none; }
}
`;

export function HeaderSearch() {
  useInjectedStyles(STYLE_ID, CSS);

  const { t } = useLanguage();
  const { query, setQuery, clear, matches, isSearching } = useSearch();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const showMenu = open && isSearching;

  useEffect(() => setCursor(0), [query]);

  useEffect(() => {
    if (!showMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [showMenu]);

  const go = useCallback(
    (slug: string) => {
      setOpen(false);
      clear();
      inputRef.current?.blur();
      router.push(`/games/${slug}`);
    },
    [clear, router]
  );

  const submit = useCallback(() => {
    const picked = matches[cursor];
    if (showMenu && picked) {
      go(picked.entry.slug);
      return;
    }
    setOpen(true);
    inputRef.current?.focus();
  }, [showMenu, matches, cursor, go]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (showMenu) setOpen(false);
      else if (query) clear();
      return;
    }
    if (!showMenu || matches.length === 0) {
      if (event.key === 'ArrowDown' && isSearching) setOpen(true);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor((c) => (c + 1) % matches.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor((c) => (c - 1 + matches.length) % matches.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const picked = matches[cursor];
      if (picked) go(picked.entry.slug);
    }
  };

  const activeId = showMenu && matches[cursor]
    ? `${listId}-${matches[cursor].entry.slug}`
    : undefined;

  return (
    <div className="hsearch" ref={rootRef}>
      <form
        className="hsearch__field"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <span className="hsearch__icon" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 24 24">
            <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </span>

        <input
          ref={inputRef}
          className="hsearch__input"
          type="search"
          autoComplete="off"
          placeholder={t('home.filters.search')}
          aria-label={t('home.filters.search')}
          role="combobox"
          aria-expanded={showMenu}
          aria-controls={showMenu ? listId : undefined}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />

        {query && (
          <button
            type="button"
            className="hsearch__clear"
            aria-label={t('search.clear')}
            onClick={() => {
              clear();
              setOpen(false);
              inputRef.current?.focus();
            }}
          >
            <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M4 4l8 8M12 4l-8 8"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </form>

      <button
        type="button"
        className="hsearch__submit"
        aria-label={t('home.filters.search')}
        title={t('home.filters.search')}
        onClick={submit}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
          <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>

      {showMenu && (
        <div
          className="hsearch__menu"
          id={listId}
          role="listbox"
          aria-label={t('search.results')}
        >
          {matches.length === 0 ? (
            <p className="hsearch__empty">{t('search.empty')}</p>
          ) : (
            matches.map(({ entry, name }, index) => {
              const Icon = GAME_ICONS[entry.slug];
              return (
                <button
                  key={entry.slug}
                  id={`${listId}-${entry.slug}`}
                  type="button"
                  role="option"
                  aria-selected={index === cursor}
                  className={
                    index === cursor
                      ? 'hsearch__option hsearch__option--active'
                      : 'hsearch__option'
                  }
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setCursor(index)}
                  onClick={() => go(entry.slug)}
                >
                  <span className="hsearch__option-icon" aria-hidden="true">
                    <Icon size={16} />
                  </span>
                  <span>{name}</span>
                  <span className="hsearch__option-slug">/{entry.slug}</span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export default HeaderSearch;
