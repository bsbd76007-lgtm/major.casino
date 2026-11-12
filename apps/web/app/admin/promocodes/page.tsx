import { PromoCodeForm, PromoCodeToggle } from '@/app/admin/promocodes/PromoCodeForm';
import { adminRequestHeaders } from '@/lib/adminApi.server';
import { API_URL } from '@/lib/endpoints';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface PromoCode {
  id: string;
  code: string;
  rankBonuses: Record<string, string>;
  maxRedemptions: number | null;
  redemptionCount: number;
  expiresAt: string | null;
  active: boolean;
  note: string | null;
}

interface PromoData {
  ranks: string[];
  cap: string;
  codes: PromoCode[];
}

async function loadCodes(): Promise<{ data?: PromoData; error?: string }> {
  const headers = await adminRequestHeaders();
  try {
    const response = await fetch(`${API_URL}/api/admin/promocodes`, { headers: headers ?? {}, cache: 'no-store' });
    if (!response.ok) return { error: `Promo codes API returned ${response.status}.` };
    return { data: (await response.json()) as PromoData };
  } catch {
    return { error: `Could not reach the game server at ${API_URL}.` };
  }
}

export default async function PromoCodesPage() {
  const { data, error } = await loadCodes();
  return (
    <div className="adm-page">
      <header className="adm-page__head">
        <h1>Promo codes</h1>
      </header>
      {data && <PromoCodeForm ranks={data.ranks} cap={data.cap} />}
      {error && <p role="alert">{error}</p>}
      {data?.codes.map((promo) => (
        <section className="metric" style={{ marginBottom: 16 }} key={promo.id}>
          <h2 className="metric__label">
            {promo.code} · {promo.active ? 'On' : 'Off'} · used {promo.redemptionCount}
            {promo.maxRedemptions === null ? '' : ` of ${promo.maxRedemptions}`}
            {promo.expiresAt ? ` · until ${promo.expiresAt.slice(0, 10)}` : ''}
          </h2>
          <p>
            {data.ranks
              .filter((rank) => promo.rankBonuses[rank])
              .map((rank) => `${rank} +${promo.rankBonuses[rank]}%`)
              .join(' · ')}
          </p>
          {promo.note && <p>{promo.note}</p>}
          <PromoCodeToggle id={promo.id} active={promo.active} />
        </section>
      ))}
      {data?.codes.length === 0 && <p>No promo codes yet.</p>}
    </div>
  );
}
