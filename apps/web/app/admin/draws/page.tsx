import { DrawForm } from '@/app/admin/draws/DrawForm';
import { adminRequestHeaders } from '@/lib/adminApi.server';
import { API_URL } from '@/lib/endpoints';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface Draw {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  drawnAt: string;
  winners: Array<{ place: number; id: string; prize: string }>;
}

async function loadDraws(): Promise<{ draws?: Draw[]; error?: string }> {
  const headers = await adminRequestHeaders();
  try {
    const response = await fetch(`${API_URL}/api/admin/draws`, { headers: headers ?? {}, cache: 'no-store' });
    if (!response.ok) return { error: `Draws API returned ${response.status}.` };
    return (await response.json()) as { draws: Draw[] };
  } catch {
    return { error: `Could not reach the game server at ${API_URL}.` };
  }
}

const day = (iso: string) => iso.slice(0, 10);

export default async function DrawsPage() {
  const { draws, error } = await loadDraws();
  return (
    <div className="adm-page">
      <header className="adm-page__head">
        <h1>Promotion draws</h1>
      </header>
      <DrawForm />
      {error && <p role="alert">{error}</p>}
      {draws?.map((draw) => (
        <section className="metric" style={{ marginBottom: 16 }} key={draw.id}>
          <h2 className="metric__label">
            {draw.title} · {day(draw.startsAt)} – {day(draw.endsAt)}
          </h2>
          <ol>
            {draw.winners.map((winner) => (
              <li key={winner.place}>
                {winner.id} — {winner.prize}
              </li>
            ))}
          </ol>
        </section>
      ))}
      {draws?.length === 0 && <p>No draws held yet.</p>}
    </div>
  );
}
