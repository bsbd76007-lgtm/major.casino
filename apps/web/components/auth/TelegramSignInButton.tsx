'use client';

import { useEffect, useState } from 'react';

import { TelegramMark } from '@/components/auth/TelegramMark';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  fetchTelegramBotId,
  requestTelegramAuth,
  type TelegramAuthData,
} from '@/lib/telegramLogin';

interface Props {
  text: 'signin_with' | 'signup_with';
  disabled?: boolean;
  // The "or" rule above the social buttons belongs to whichever comes first.
  withDivider?: boolean;
  onAuth: (data: TelegramAuthData) => void;
  onError: (message?: string) => void;
}

export function TelegramSignInButton({
  text,
  disabled = false,
  withDivider = false,
  onAuth,
  onError,
}: Props) {
  const { t, locale } = useLanguage();
  const [botId, setBotId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    void fetchTelegramBotId().then((id) => {
      if (live) setBotId(id);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!botId) return null;

  return (
    <div className={withDivider ? 'auth__google' : 'auth__telegram'}>
      {withDivider && (
        <div className="auth__divider" role="separator">
          <span>{t('auth.or')}</span>
        </div>
      )}
      <button
        type="button"
        className="auth__gbtn"
        disabled={disabled || open}
        aria-busy={disabled || open || undefined}
        onClick={async () => {
          setOpen(true);
          try {
            const data = await requestTelegramAuth(botId, locale);
            if (data) onAuth(data);
          } catch (err) {
            console.error('[telegram] sign-in could not start', err);
            onError();
          } finally {
            setOpen(false);
          }
        }}
      >
        <span className="auth__gbtn-mark" aria-hidden="true">
          <TelegramMark size={16} />
        </span>
        <span>{t(text === 'signin_with' ? 'auth.telegramSignIn' : 'auth.telegramSignUp')}</span>
      </button>
    </div>
  );
}
