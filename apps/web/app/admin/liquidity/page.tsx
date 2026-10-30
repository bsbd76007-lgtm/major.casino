import { ReserveForm } from '@/app/admin/liquidity/ReserveForm';

import { adminRequestHeaders } from '@/lib/adminApi.server';
import { API_URL } from '@/lib/endpoints';
import { formatDecimalString } from '@/lib/decimal';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface LiquidityReport {
  owed: {
    playerCash: string;
    pendingWithdrawals: string;
    affiliateBalances: string;
    unclaimedRakeback: string;
    total: string;
  };
  bonusMoney: string;
  reserve: string;
  reserveUpdatedAt: string | null;
  coverage: number | null;
  status: 'ok' | 'watch' | 'danger' | 'unset';
  safeMaxWin: string;
  maxWinRisks: Array<{ gameType: string; maxWin: string; reason: 'uncapped' | 'above_safe' }>;
  generatedAt: string;
}

async function loadReport() {
  const headers = await adminRequestHeaders();
  try {
    const response = await fetch(`${API_URL}/api/admin/liquidity`, {
      headers: headers ?? {},
      cache: 'no-store',
    });
    if (!response.ok) return { error: `Liquidity API returned ${response.status}.` };
    return { data: (await response.json()) as LiquidityReport };
  } catch {
    return { error: `Could not reach the game server at ${API_URL}.` };
  }
}

const usd = (value: string) => `$${formatDecimalString(value, 2)}`;

const STATUS_TEXT: Record<LiquidityReport['status'], string> = {
  ok: 'Covered. The reserve is at least 1.5× what players are owed.',
  watch: 'Thin. The reserve covers what is owed, but with less than a 1.5× buffer. Top up before running promotions.',
  danger: 'Cash-gap risk. The reserve is under 1.2× what is owed. Top up now, and lower max-win caps until you do.',
  unset: 'No reserve entered yet, so coverage cannot be measured. Enter the cash you hold below.',
};

function Metric({ label, value, note, tone }: {
  label: string;
  value: string;
  note?: string;
  tone?: 'positive' | 'negative';
}) {
  return (
    <article className="metric">
      <h2 className="metric__label">{label}</h2>
      <p className={`metric__value${tone ? ` metric__value--${tone}` : ''}`}>{value}</p>
      {note && <p className="metric__note">{note}</p>}
    </article>
  );
}

export default async function LiquidityPage() {
  const result = await loadReport();

  return (
    <>
      <header className="admin__head">
        <h1 className="admin__title">Liquidity</h1>
        <p className="admin__sub">
          What the platform owes players and partners right now, against the cash it holds.
        </p>
      </header>

      {result.error ? (
        <div className="admin__error" role="alert">
          <strong>Liquidity report unavailable.</strong> {result.error}
        </div>
      ) : (
        <LiquidityView report={result.data!} />
      )}
    </>
  );
}

function LiquidityView({ report }: { report: LiquidityReport }) {
  const tone =
    report.status === 'ok' ? 'positive' : report.status === 'unset' ? undefined : 'negative';

  return (
    <>
      <section className="metrics" style={{ marginBottom: 16 }}>
        <Metric
          label="Coverage"
          value={report.coverage === null ? '—' : `${report.coverage.toFixed(2)}×`}
          note={STATUS_TEXT[report.status]}
          tone={tone}
        />
        <Metric label="Owed now" value={usd(report.owed.total)} note="Withdrawable by players and partners" />
        <Metric label="Cash reserve" value={usd(report.reserve)} />
        <Metric
          label="Bonus money"
          value={usd(report.bonusMoney)}
          note="Not withdrawable yet. Turns into owed cash as players finish wagering."
        />
      </section>

      <ReserveForm reserve={report.reserve} updatedAt={report.reserveUpdatedAt} />

      <div className="tbl__wrap" style={{ marginBottom: 16 }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Owed to</th>
              <th className="tbl__num">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Player cash balances</td><td className="tbl__num">{usd(report.owed.playerCash)}</td></tr>
            <tr><td>Pending withdrawals</td><td className="tbl__num">{usd(report.owed.pendingWithdrawals)}</td></tr>
            <tr><td>Partner (affiliate) balances</td><td className="tbl__num">{usd(report.owed.affiliateBalances)}</td></tr>
            <tr><td>Unclaimed rakeback</td><td className="tbl__num">{usd(report.owed.unclaimedRakeback)}</td></tr>
            <tr><td><b>Total</b></td><td className="tbl__num"><b>{usd(report.owed.total)}</b></td></tr>
          </tbody>
        </table>
      </div>

      <section className="metric">
        <h2 className="metric__label">Max-win exposure</h2>
        <p className="metric__note">
          No single win should be able to take more than 5% of the reserve. At the current reserve
          that is {usd(report.safeMaxWin)}. Set caps in Risk Controls.
        </p>
        {report.maxWinRisks.length === 0 ? (
          <p className="metric__note">Every game&apos;s max-win cap is within that limit.</p>
        ) : (
          <div className="tbl__wrap" style={{ marginTop: 8 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Game</th>
                  <th className="tbl__num">Max win</th>
                  <th>Problem</th>
                </tr>
              </thead>
              <tbody>
                {report.maxWinRisks.map((risk) => (
                  <tr key={risk.gameType}>
                    <td>{risk.gameType}</td>
                    <td className="tbl__num">{risk.reason === 'uncapped' ? '—' : usd(risk.maxWin)}</td>
                    <td>{risk.reason === 'uncapped' ? 'No cap: one win can be any size' : 'Above 5% of reserve'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
