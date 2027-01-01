import { TournamentForm, type AdminTournament } from '@/app/admin/tournaments/TournamentForm';
import { adminRequestHeaders } from '@/lib/adminApi.server';
import { API_URL } from '@/lib/endpoints';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function loadTournaments(): Promise<{ tournaments?: AdminTournament[]; error?: string }> {
  const headers = await adminRequestHeaders();
  try {
    const response = await fetch(`${API_URL}/api/admin/tournaments`, { headers: headers ?? {}, cache: 'no-store' });
    if (!response.ok) return { error: `Tournaments API returned ${response.status}.` };
    return (await response.json()) as { tournaments: AdminTournament[] };
  } catch {
    return { error: `Could not reach the game server at ${API_URL}.` };
  }
}

const when = (iso: string | null) => (iso ? iso.slice(0, 16).replace('T', ' ') : 'not set');

function status(entry: AdminTournament): string {
  if (!entry.active) return 'Hidden';
  const now = Date.now();
  if (entry.startsAt && now < Date.parse(entry.startsAt)) return 'Upcoming';
  if (entry.endsAt && now >= Date.parse(entry.endsAt)) return 'Ended';
  return 'Running';
}

export default async function TournamentsPage() {
  const { tournaments, error } = await loadTournaments();
  return (
    <div className="adm-page">
      <header className="adm-page__head">
        <h1>Tournaments</h1>
      </header>
      {error && <p role="alert">{error}</p>}
      {tournaments && (
        <section className="metric" style={{ marginBottom: 16 }}>
          <details>
            <summary>Add a tournament</summary>
            <TournamentForm />
          </details>
        </section>
      )}
      {tournaments?.map((entry) => (
        <section className="metric" style={{ marginBottom: 16 }} key={entry.id}>
          <h2 className="metric__label">
            {entry.name.en} · {status(entry)}
          </h2>
          <p>
            {when(entry.startsAt)} – {when(entry.endsAt)} UTC
            {entry.period ? `, repeats every ${entry.period}` : ''} · {entry.prize.en}
          </p>
          <details>
            <summary>{entry.kind === 'draw' ? 'Change dates or photo' : 'Edit'}</summary>
            <TournamentForm tournament={entry} />
          </details>
        </section>
      ))}
    </div>
  );
}
