import { GameToggles } from '@/app/admin/games/GameToggles';
import { adminRequestHeaders } from '@/lib/adminApi.server';
import { API_URL } from '@/lib/endpoints';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function loadHidden(): Promise<{ hidden?: string[]; error?: string }> {
  const headers = await adminRequestHeaders();
  try {
    const response = await fetch(`${API_URL}/api/admin/games`, { headers: headers ?? {}, cache: 'no-store' });
    if (!response.ok) return { error: `Games API returned ${response.status}.` };
    return (await response.json()) as { hidden: string[] };
  } catch {
    return { error: `Could not reach the game server at ${API_URL}.` };
  }
}

export default async function GamesAdminPage() {
  const { hidden, error } = await loadHidden();
  return (
    <div className="adm-page">
      <header className="adm-page__head">
        <h1>Games</h1>
      </header>
      <p>
        A removed game disappears from the site and takes no new bets, real or demo. Players can still finish a round
        they have started, and past bets are kept.
      </p>
      {error && <p role="alert">{error}</p>}
      {hidden && <GameToggles initial={hidden} />}
    </div>
  );
}
