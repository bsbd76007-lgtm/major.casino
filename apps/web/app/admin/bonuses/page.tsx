import { BonusForm } from '@/app/admin/bonuses/BonusForm';
import { adminRequestHeaders } from '@/lib/adminApi.server';
import { ratePercent, type Bonus } from '@/lib/bonuses';
import { API_URL } from '@/lib/endpoints';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function loadBonuses(): Promise<{ bonuses?: Bonus[]; error?: string }> {
  const headers = await adminRequestHeaders();
  try {
    const response = await fetch(`${API_URL}/api/admin/bonuses`, { headers: headers ?? {}, cache: 'no-store' });
    if (!response.ok) return { error: `Bonuses API returned ${response.status}.` };
    return (await response.json()) as { bonuses: Bonus[] };
  } catch {
    return { error: `Could not reach the game server at ${API_URL}.` };
  }
}

function title(bonus: Bonus): string {
  if (bonus.name.en) return bonus.name.en;
  return bonus.kind === 'friday' ? 'Friday bonus' : `Deposit ${bonus.deposit} bonus`;
}

function summary(bonus: Bonus): string {
  if (bonus.kind === 'card') return bonus.text.en;
  const terms = `${ratePercent(bonus.rate ?? '0')}%, up to $${bonus.cap}`;
  return bonus.kind === 'friday' ? `${terms} a week` : `Deposit ${bonus.deposit}: ${terms}`;
}

export default async function BonusesAdminPage() {
  const { bonuses, error } = await loadBonuses();
  return (
    <div className="adm-page">
      <header className="adm-page__head">
        <h1>Bonuses</h1>
      </header>
      {error && <p role="alert">{error}</p>}
      {bonuses && (
        <section className="metric" style={{ marginBottom: 16 }}>
          <details>
            <summary>Add a deposit bonus</summary>
            <BonusForm kind="deposit" />
          </details>
          <details style={{ marginTop: 12 }}>
            <summary>Add an information card</summary>
            <BonusForm kind="card" />
          </details>
        </section>
      )}
      {bonuses?.map((bonus) => (
        <section className="metric" style={{ marginBottom: 16 }} key={bonus.id}>
          <h2 className="metric__label">
            {title(bonus)} · {bonus.active ? 'On' : 'Off'}
          </h2>
          <p>{summary(bonus)}</p>
          <details>
            <summary>{bonus.kind === 'friday' ? 'Edit' : 'Edit or remove'}</summary>
            <BonusForm kind={bonus.kind} bonus={bonus} />
          </details>
        </section>
      ))}
    </div>
  );
}
