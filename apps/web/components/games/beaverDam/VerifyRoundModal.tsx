'use client';

import { useEffect, useState } from 'react';

import type { BeaverDamRound } from '@major/shared/beaver-dam';

import { CellArt } from '@/components/games/beaverDam/art';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { PanelInput, PrimaryButton, SecondaryButton } from '@/components/ui/PanelControls';
import { verifyBeaverDam } from '@/lib/beaverDamVerify';

export interface VerifiableRound {
  hashedServerSeed: string;
  clientSeed: string;
  nonce: number;
  multiplier: number;
}

type Verdict =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'badSeed' }
  | { kind: 'done'; round: BeaverDamRound; matches: boolean };

// Rebuilds a round in the browser from its seeds with the same engine the
// server ran. The server seed is secret while its pair is live; it is shown
// in Provably fair once the player rotates to a new pair.
export function VerifyRoundModal({
  open,
  round,
  onClose,
  onOpenFairness,
}: {
  open: boolean;
  round: VerifiableRound | null;
  onClose: () => void;
  onOpenFairness: () => void;
}) {
  const { t } = useLanguage();
  const [serverSeed, setServerSeed] = useState('');
  const [clientSeed, setClientSeed] = useState('');
  const [nonce, setNonce] = useState('');
  const [hash, setHash] = useState('');
  const [verdict, setVerdict] = useState<Verdict>({ kind: 'idle' });

  useEffect(() => {
    if (!open) return;
    setVerdict({ kind: 'idle' });
    if (round) {
      setClientSeed(round.clientSeed);
      setNonce(String(round.nonce));
      setHash(round.hashedServerSeed);
    }
    const id = setTimeout(() => document.getElementById('bd-v-server')?.focus(), 0);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, round, onClose]);

  if (!open) return null;

  const run = async () => {
    const n = Number(nonce);
    if (!serverSeed.trim() || !clientSeed.trim() || !Number.isInteger(n) || n < 0) return;
    setVerdict({ kind: 'working' });
    const result = await verifyBeaverDam({ serverSeed: serverSeed.trim(), hashedServerSeed: hash, clientSeed: clientSeed.trim(), nonce: n });
    if (!result.commitmentOk || !result.round) return setVerdict({ kind: 'badSeed' });
    const recorded = round && round.clientSeed === clientSeed.trim() && round.nonce === n ? round.multiplier : null;
    setVerdict({ kind: 'done', round: result.round, matches: recorded === null || recorded === result.round.multiplier });
  };

  return (
    <div className="bd__modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bd__dialog" role="dialog" aria-modal="true" aria-labelledby="bd-verify-title">
        <h2 id="bd-verify-title">{t('beaverDam.verifyTitle')}</h2>
        {!round && <p className="bd__note">{t('beaverDam.noRound')}</p>}

        <PanelInput
          variant="beaver"
          id="bd-v-server"
          label={t('beaverDam.serverSeed')}
          value={serverSeed}
          onChange={(e) => setServerSeed(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        <button type="button" className="bd__link" onClick={onOpenFairness}>
          {t('beaverDam.revealSeed')}
        </button>
        <PanelInput variant="beaver" id="bd-v-hash" label={t('beaverDam.serverSeedHash')} value={hash} onChange={(e) => setHash(e.target.value)} spellCheck={false} />
        <div className="bd__dialog-row">
          <div style={{ flex: '1 1 auto' }}>
            <PanelInput variant="beaver" id="bd-v-client" label={t('beaverDam.clientSeed')} value={clientSeed} onChange={(e) => setClientSeed(e.target.value)} spellCheck={false} />
          </div>
          <div style={{ flex: '0 0 96px' }}>
            <PanelInput variant="beaver" id="bd-v-nonce" label={t('beaverDam.nonce')} inputMode="numeric" value={nonce} onChange={(e) => setNonce(e.target.value.replace(/\D/g, ''))} />
          </div>
        </div>

        <PrimaryButton variant="beaver" disabled={verdict.kind === 'working' || !serverSeed.trim()} onClick={run}>
          {verdict.kind === 'working' ? t('beaverDam.verifying') : t('beaverDam.verifyRun')}
        </PrimaryButton>

        {verdict.kind === 'badSeed' && <p className="bd__bad">{t('beaverDam.verifyBadSeed')}</p>}
        {verdict.kind === 'done' && (
          <>
            <p className={verdict.matches ? 'bd__ok' : 'bd__bad'}>
              {verdict.matches
                ? t('beaverDam.verifyOk', { multiplier: verdict.round.multiplier.toFixed(2) })
                : t('beaverDam.verifyMismatch', { recorded: round?.multiplier.toFixed(2) ?? '?', multiplier: verdict.round.multiplier.toFixed(2) })}
            </p>
            <p className="bd__note">
              {t('beaverDam.verifyDetail', {
                spins: verdict.round.spins.length,
                cascades: verdict.round.cascades,
                size: verdict.round.finalSize,
              })}
            </p>
            <div className="bd__mini" aria-label={t('beaverDam.finalBoard')}>
              {verdict.round.finalBoard.map((row, r) => (
                <div key={r} className="bd__mini-row" style={{ gridTemplateColumns: `repeat(${row.length}, 1fr)` }}>
                  {[...row].map((code, c) => (
                    <div key={c} className="bd__mini-cell">
                      <CellArt code={code} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}

        <SecondaryButton variant="beaver" onClick={onClose}>
          {t('beaverDam.close')}
        </SecondaryButton>
      </div>
    </div>
  );
}

export default VerifyRoundModal;
