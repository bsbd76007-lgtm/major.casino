'use client';

import { useEffect } from 'react';

import { MusicIcon, VolumeIcon, VolumeOffIcon } from '@/components/icons/ui';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { requestMusic, setSoundPrefs, useSoundPrefs } from '@/lib/sound';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-sound-toggle-styles';
const CSS = `
.sndt { display: inline-flex; gap: 6px; margin-left: auto; align-self: center; }
.sndt__btn { position: relative; display: grid; place-items: center; width: 32px; height: 32px;
  padding: 0; color: var(--mj-muted); background: var(--mj-panel-2);
  border: 1px solid var(--mj-line); border-radius: var(--mj-r); cursor: pointer;
  transition: color var(--mj-t), background var(--mj-t), border-color var(--mj-t); }
.sndt__btn:hover { color: var(--mj-text); background: var(--mj-hover); }
.sndt__btn[aria-pressed="true"] { color: var(--mj-accent); border-color: var(--mj-accent); }
.sndt__btn:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.sndt__btn--music[aria-pressed="false"]::after { content: ''; position: absolute; left: 7px; right: 7px;
  top: 50%; height: 2px; margin-top: -1px; background: currentColor; transform: rotate(-45deg); }
`;

export function SoundToggle() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const prefs = useSoundPrefs();

  // A game page is where the background track belongs; it starts on the next
  // tap if the player has it on, and stops when they leave the table.
  useEffect(() => {
    requestMusic(true);
    return () => requestMusic(false);
  }, []);

  return (
    <span className="sndt">
      <button
        type="button"
        className="sndt__btn"
        aria-pressed={prefs.sfx}
        aria-label={t('sound.effects')}
        title={t('sound.effects')}
        onClick={() => setSoundPrefs({ sfx: !prefs.sfx })}
      >
        {prefs.sfx ? <VolumeIcon /> : <VolumeOffIcon />}
      </button>
      <button
        type="button"
        className="sndt__btn sndt__btn--music"
        aria-pressed={prefs.music}
        aria-label={t('sound.music')}
        title={t('sound.music')}
        onClick={() => setSoundPrefs({ music: !prefs.music })}
      >
        <MusicIcon />
      </button>
    </span>
  );
}

export default SoundToggle;
