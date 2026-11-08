'use client';

import { useEffect, useState } from 'react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { apiJson } from '@/lib/api';
import { formatDecimalString } from '@/lib/decimal';
import { gameIdentity } from '@/lib/gameIdentity';

interface BigWin {
  id: string;
  username: string;
  gameType: string;
  payout: string;
  multiplier: number;
}

// The week's biggest payouts, read from settled rounds. Empty means nobody
// has won yet, and then nothing is shown: there are no sample rows here.
export function BigWins() {
  const { t } = useLanguage();
  const [wins, setWins] = useState<BigWin[]>([]);

  useEffect(() => {
    let live = true;
    apiJson<{ wins: BigWin[] }>('api/bets/big-wins')
      .then((body) => live && setWins(body.wins))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (wins.length === 0) return null;

  return (
    <section className="info__section" style={{ marginTop: 24 }}>
      <h2>{t('home.bigWins')}</h2>
      <div className="info__table-wrap">
        <table className="info__table">
          <tbody>
            {wins.map((win) => (
              <tr key={win.id}>
                <td>
                  <b>{win.username}</b>
                </td>
                <td>{t(`games.${gameIdentity(win.gameType).slug}.name`)}</td>
                <td>{win.multiplier.toFixed(2)}×</td>
                <td style={{ textAlign: 'right' }}>
                  <b>${formatDecimalString(win.payout, 2)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default BigWins;
