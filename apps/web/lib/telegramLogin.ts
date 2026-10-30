import { API_URL } from '@/lib/token';

const WIDGET_SRC = 'https://telegram.org/js/telegram-widget.js?22';

// What the Login Widget hands back; the server re-checks every field against
// the bot token, so none of it is trusted here.
export type TelegramAuthData = Record<string, string | number>;

interface TelegramLoginApi {
  auth(
    options: { bot_id: string; request_access?: 'write'; lang?: string },
    callback: (data: TelegramAuthData | false) => void
  ): void;
}

declare global {
  interface Window {
    Telegram?: { Login?: TelegramLoginApi };
  }
}

let widget: Promise<TelegramLoginApi> | null = null;

function loadWidget(): Promise<TelegramLoginApi> {
  if (window.Telegram?.Login) return Promise.resolve(window.Telegram.Login);
  widget ??= new Promise<TelegramLoginApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = WIDGET_SRC;
    script.async = true;
    script.onload = () =>
      window.Telegram?.Login
        ? resolve(window.Telegram.Login)
        : reject(new Error('Telegram widget loaded without its Login API'));
    script.onerror = () => {
      widget = null;
      reject(new Error('Telegram widget could not be loaded'));
    };
    document.head.appendChild(script);
  });
  return widget;
}

export async function fetchTelegramBotId(): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/api/auth/telegram/config`);
    if (!response.ok) return null;
    const body = (await response.json()) as { enabled?: unknown; botId?: unknown };
    return body.enabled === true && typeof body.botId === 'string' ? body.botId : null;
  } catch {
    return null;
  }
}

// Opens Telegram's own authorisation popup. Resolves with the signed payload,
// or null when the player closes it without confirming.
export async function requestTelegramAuth(
  botId: string,
  lang?: string
): Promise<TelegramAuthData | null> {
  const login = await loadWidget();
  return new Promise((resolve) => {
    login.auth({ bot_id: botId, request_access: 'write', lang }, (data) =>
      resolve(data || null)
    );
  });
}
