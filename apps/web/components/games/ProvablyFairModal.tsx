'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useLanguage } from '@/components/providers/LanguageProvider';

import { useInjectedStyles } from '@/lib/useInjectedStyles';
import {

  calculateOutcome,
  verifyCoinflip,
  verifyCommitment,
  LEGACY_CRASH_EDGES,
  verifyCrash,
  verifyDice,
  verifyLimbo,
  verifyMines,
  verifyRoulette,
  VERIFIABLE_GAMES,
  type VerifiableGame,
} from '@/lib/verify';
export const CLIENT_SEED_MIN_LENGTH = 4;
export const CLIENT_SEED_MAX_LENGTH = 128;

export interface ProvablyFairModalProps {
  open: boolean;
  onClose: () => void;
  clientSeed: string;
  hashedServerSeed: string;
  nonce: number;
  loading?: boolean;
  previousServerSeed?: string | null;
  previousHashedServerSeed?: string | null;
  onRotateSeed: (clientSeed: string) => void | Promise<void>;
  rotating?: boolean;
  error?: string | null;
  className?: string;
}

const STYLE_ID = 'mj-pf-modal-styles';
const CSS = `
.mj-pf__backdrop { position: fixed; inset: 0; z-index: 1000; display: flex;
  align-items: center; justify-content: center; padding: 10px;
  background: rgba(5, 8, 12, .72); backdrop-filter: blur(3px);
  animation: mj-pf-fade .16s ease-out; }
.mj-pf { width: 100%; max-width: 520px; max-height: calc(100vh - 32px);
  overflow-y: auto; box-sizing: border-box; padding: 8px;
  background: var(--mj-panel); border: var(--mj-edge); border-radius: var(--mj-r-lg);
  color: var(--mj-text);
  font-family: var(--mj-font);
  animation: mj-pf-rise .18s ease-out; }
.mj-pf__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.mj-pf__title { margin: 0; font-size: 17px; font-weight: 700; }
.mj-pf__sub { margin: 6px 0 0; font-size: 13px; line-height: 1.5; color: var(--mj-muted); }
.mj-pf__close { flex: 0 0 auto; width: 32px; height: 32px; display: grid; place-items: center;
  font-size: 18px; line-height: 1; color: var(--mj-text); background: var(--mj-line-2);
  border: 1px solid var(--mj-line); border-radius: var(--mj-r); cursor: pointer;
  transition: color var(--mj-t), border-color var(--mj-t); }
.mj-pf__close:hover { color: var(--mj-text); border-color: var(--mj-line-2); }
.mj-pf__close:focus-visible { outline: none; border-color: var(--mj-accent); box-shadow: var(--mj-ring); }
.mj-pf__list { display: flex; flex-direction: column; gap: 12px; margin: 16px 0 0; }
.mj-pf__item { display: flex; flex-direction: column; gap: 4px; }
.mj-pf__key { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600;
  letter-spacing: .05em; text-transform: uppercase; color: var(--mj-muted); }
.mj-pf__val { display: flex; align-items: center; gap: 8px; }
.mj-pf__hint { display: inline-grid; place-items: center; width: 14px; height: 14px;
  font-size: 9.5px; font-weight: 700; letter-spacing: 0; color: var(--mj-muted);
  background: var(--mj-line-2); border-radius: 50%; cursor: help; }
.mj-pf__hint:hover { color: var(--mj-text); }
.mj-pf__hint:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.mj-pf__code { flex: 1 1 auto; min-width: 0; padding: 8px 6px; font-size: 12.5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--mj-text);
  background: var(--mj-bg); border: 1px solid var(--mj-hover-2); border-radius: var(--mj-r);
  overflow-wrap: anywhere; }
.mj-pf__code--muted { color: var(--mj-dim); font-style: italic; }
.mj-pf__copy { flex: 0 0 auto; padding: 8px 6px; font-size: 12px; font-weight: 600;
  color: var(--mj-text); background: var(--mj-panel-2); border: 1px solid var(--mj-line); border-radius: var(--mj-r);
  cursor: pointer; transition: background var(--mj-t), color var(--mj-t); }
.mj-pf__copy:hover { background: var(--mj-hover-2); color: #fff; }
.mj-pf__copy:focus-visible { outline: none; border-color: var(--mj-accent); box-shadow: var(--mj-ring); }
.mj-pf__rotate { margin: 20px 0 0; padding: 10px 0 0; border-top: 1px solid var(--mj-hover-2); }
.mj-pf__row { display: flex; gap: 8px; margin-top: 8px; }
.mj-pf__input { flex: 1 1 auto; min-width: 0; box-sizing: border-box; padding: 10px 8px;
  font-size: 13px; font-family: var(--mj-num);
  color: var(--mj-text); background: var(--mj-sunken); border: 1px solid var(--mj-hairline);
  border-radius: var(--mj-r); box-shadow: var(--mj-input-inset);
  outline: none; transition: border-color var(--mj-t), box-shadow var(--mj-t); }
.mj-pf__input:focus-visible { border-color: var(--mj-accent);
  box-shadow: var(--mj-input-inset), var(--mj-ring); }
.mj-pf__input[aria-invalid="true"] { border-color: var(--mj-red); }
.mj-pf__dice { flex: 0 0 auto; padding: 0 8px; font-size: 15px; color: var(--mj-text);
  background: var(--mj-panel-2); border: 1px solid var(--mj-line); border-radius: var(--mj-r); cursor: pointer; }
.mj-pf__dice:hover { background: var(--mj-hover-2); }
.mj-pf__dice:focus-visible { outline: none; border-color: var(--mj-accent); box-shadow: var(--mj-ring); }
.mj-pf__warn { margin: 10px 0 0; font-size: 12px; line-height: 1.5; color: var(--mj-muted); }
.mj-pf__err { margin: 10px 0 0; font-size: 12.5px; font-weight: 500; color: var(--mj-red); }
.mj-pf__submit { width: 100%; margin-top: 12px; padding: 8px 10px; font-size: 14px;
  font-weight: 700; color: var(--mj-bg); background: var(--mj-accent); border: none; border-radius: var(--mj-r);
  cursor: pointer; transition: filter var(--mj-t); }
.mj-pf__submit:hover:not(:disabled) { filter: brightness(1.08); }
.mj-pf__submit:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.mj-pf__submit:disabled { opacity: .5; cursor: not-allowed; }
@keyframes mj-pf-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes mj-pf-rise { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) {
  .mj-pf__backdrop, .mj-pf { animation: none; }
}
`;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function randomClientSeed(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function CopyableField({
  label,
  value,
  placeholder,
  hint,
}: {
  label: string;
  value?: string | null;
  placeholder?: string;
  hint?: string;
}) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }, [value]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="mj-pf__item">
      <span className="mj-pf__key">
        {label}
        {hint && (
          <span className="mj-pf__hint tip" title={hint} tabIndex={0} role="note">
            ?
          </span>
        )}
      </span>
      <div className="mj-pf__val">
        <code className={value ? 'mj-pf__code' : 'mj-pf__code mj-pf__code--muted'}>
          {value || placeholder || '—'}
        </code>
        {value && (
          <button
            type="button"
            className="mj-pf__copy"
            onClick={copy}
            aria-label={t('fair.copy', { label })}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>
    </div>
  );
}

export function ProvablyFairModal({
  open,
  onClose,
  clientSeed,
  hashedServerSeed,
  nonce,
  loading = false,
  previousServerSeed = null,
  previousHashedServerSeed = null,
  onRotateSeed,
  rotating = false,
  error = null,
  className,
}: ProvablyFairModalProps) {
  const { t } = useLanguage();
  useInjectedStyles(STYLE_ID, CSS);

  const titleId = useId();
  const seedInputId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const [nextSeed, setNextSeed] = useState(clientSeed);
  const [touched, setTouched] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => setIsMounted(true), []);

  useEffect(() => {
    if (open) {
      setNextSeed(clientSeed);
      setTouched(false);
    }
  }, [open, clientSeed]);

  useEffect(() => {
    if (!open) return;

    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const node = dialogRef.current;
    node?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !node) return;

      const focusable = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  const trimmed = nextSeed.trim();
  const tooShort = trimmed.length < CLIENT_SEED_MIN_LENGTH;
  const tooLong = trimmed.length > CLIENT_SEED_MAX_LENGTH;
  const invalid = tooShort || tooLong;
  const validationMessage = tooShort
    ? `Client seed must be at least ${CLIENT_SEED_MIN_LENGTH} characters`
    : tooLong
      ? `Client seed must be at most ${CLIENT_SEED_MAX_LENGTH} characters`
      : null;

  const [verifierServerSeed, setVerifierServerSeed] = useState('');
  const [verifierClientSeed, setVerifierClientSeed] = useState(clientSeed);
  const [verifierNonce, setVerifierNonce] = useState(nonce.toString());
  const [verifierGame, setVerifierGame] = useState<VerifiableGame>('CRASH');
  const [verifierMines, setVerifierMines] = useState('3');
  const [verificationResult, setVerificationResult] = useState<string | null>(null);
  const [computedOutcome, setComputedOutcome] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setVerifierServerSeed('');
      setVerifierClientSeed(clientSeed);
      setVerifierNonce(nonce.toString());
      setVerificationResult(null);
      setComputedOutcome(null);
      setVerificationError(null);
    }
  }, [open, clientSeed, nonce]);

  const verifyOutcome = useCallback(async () => {
    setVerificationResult(null);
    setComputedOutcome(null);
    setVerificationError(null);

    const serverSeed = verifierServerSeed.trim();
    const clientSeed = verifierClientSeed.trim();
    const nonceValue = Number(verifierNonce);

    if (!serverSeed || !clientSeed || !Number.isInteger(nonceValue) || nonceValue < 0) {
      setVerificationError('Please provide valid server seed, client seed and nonce.');
      return;
    }

    try {
      const commitment = previousHashedServerSeed ?? hashedServerSeed;
      const matches = commitment
        ? await verifyCommitment(serverSeed, commitment)
        : null;

      setVerificationResult(
        matches === null
          ? 'No commitment available to check this seed against.'
          : matches
            ? 'Seed commitment is valid — this server seed matches the published hash.'
            : 'Seed commitment does NOT match the published hash.'
      );

      const raw = await calculateOutcome(serverSeed, clientSeed, nonceValue);
      let detail: string;

      switch (verifierGame) {
        case 'CRASH': {
          const current = await verifyCrash(serverSeed, clientSeed, nonceValue);
          const legacy = await Promise.all(
            LEGACY_CRASH_EDGES.map(async (edge) => {
              const value = await verifyCrash(serverSeed, clientSeed, nonceValue, edge);
              return `${value.toFixed(2)}× at the older ${edge * 100}% edge`;
            })
          );
          detail = `${current.toFixed(2)}× (${legacy.join('; ')})`;
          break;
        }
        case 'ROULETTE':
          detail = `pocket ${await verifyRoulette(serverSeed, clientSeed, nonceValue)}`;
          break;
        case 'MINES': {
          const count = Math.min(24, Math.max(1, Number(verifierMines) || 3));
          const tiles = await verifyMines(serverSeed, clientSeed, nonceValue, count);
          detail = `mines at tiles ${tiles.join(', ')}`;
          break;
        }
        case 'DICE':
          detail = `roll ${(await verifyDice(serverSeed, clientSeed, nonceValue)).toFixed(2)}`;
          break;
        case 'LIMBO':
          detail = `${(await verifyLimbo(serverSeed, clientSeed, nonceValue)).toFixed(2)}×`;
          break;
        case 'COINFLIP':
          detail = await verifyCoinflip(serverSeed, clientSeed, nonceValue);
          break;
        default:
          detail = raw.toFixed(12);
      }

      setComputedOutcome(`${detail}  (raw ${raw.toFixed(12)})`);
    } catch (err) {
      setVerificationError(err instanceof Error ? err.message : 'Verification failed.');
    }
  }, [
    hashedServerSeed,
    previousHashedServerSeed,
    verifierServerSeed,
    verifierClientSeed,
    verifierNonce,
    verifierGame,
    verifierMines,
  ]);

  const handleRotate = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      setTouched(true);
      if (invalid || rotating) return;
      void onRotateSeed(trimmed);
    },
    [invalid, rotating, onRotateSeed, trimmed]
  );

  if (!open || !isMounted) return null;

  return createPortal(
    <div
      className="mj-pf__backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={className ? `mj-pf ${className}` : 'mj-pf'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="mj-pf__head">
          <div>
            <h2 className="mj-pf__title" id={titleId}>
              {t('fair.title')}
            </h2>
            <p className="mj-pf__sub">
              Every outcome is derived from HMAC-SHA256(server seed, client
              seed:nonce). The server publishes the hash of its seed before you
              bet, so it cannot change the result afterwards.
            </p>
          </div>
          <button
            type="button"
            className="mj-pf__close"
            onClick={onClose}
            aria-label={t('fair.close')}
          >
            ×
          </button>
        </div>

        <div className="mj-pf__list">
          <CopyableField
            hint="Your half of the randomness. You choose it, so the server cannot know the outcome in advance."
            label="Client seed"
            value={clientSeed}
            placeholder={loading ? t('fair.loading') : undefined}
          />
          <CopyableField
            hint="The server's half, published as a hash before you bet. It commits to a seed that cannot be changed afterwards."
            label="Server seed (hashed)"
            value={hashedServerSeed}
            placeholder={loading ? t('fair.loading') : undefined}
          />
          <div className="mj-pf__item">
            <span className="mj-pf__key">
              {t('fair.nonce')}
              <span
                className="mj-pf__hint tip"
                title={t('fair.nonceHint')}
                tabIndex={0}
                role="note"
              >
                ?
              </span>
            </span>
            <div className="mj-pf__val">
              <code className={loading ? 'mj-pf__code mj-pf__code--muted' : 'mj-pf__code'}>
                {loading ? 'Loading…' : nonce}
              </code>
            </div>
          </div>
          <CopyableField
            hint="The seed behind your earlier rounds, revealed now that the pair is retired. Hash it to check it matches the commitment shown at the time."
            label="Previous server seed (revealed)"
            value={previousServerSeed}
            placeholder={t('fair.previousSeedPlaceholder')}
          />
          {previousHashedServerSeed && (
            <CopyableField
              label="Previous server seed (hash)"
              value={previousHashedServerSeed}
            />
          )}
        </div>

        <form className="mj-pf__rotate" onSubmit={handleRotate} noValidate>
          <label className="mj-pf__key" htmlFor={seedInputId}>
            {t('fair.rotatePair')}
          </label>
          <div className="mj-pf__row">
            <input
              id={seedInputId}
              className="mj-pf__input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={nextSeed}
              maxLength={CLIENT_SEED_MAX_LENGTH}
              placeholder={t('fair.newClientSeed')}
              onChange={(event) => setNextSeed(event.target.value)}
              onBlur={() => setTouched(true)}
              disabled={rotating || loading}
              aria-invalid={touched && invalid}
              aria-describedby={touched && validationMessage ? `${seedInputId}-err` : undefined}
            />
            <button
              type="button"
              className="mj-pf__dice"
              onClick={() => setNextSeed(randomClientSeed())}
              disabled={rotating || loading}
              aria-label={t('fair.randomSeed')}
            >
              ⟳
            </button>
          </div>

          <p className="mj-pf__warn">
            Rotating reveals your current server seed so you can verify past
            bets, issues a new commitment, and resets the nonce to 0.
          </p>

          {touched && validationMessage && (
            <p className="mj-pf__err" id={`${seedInputId}-err`} role="alert">
              {validationMessage}
            </p>
          )}
          {error && (
            <p className="mj-pf__err" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="mj-pf__submit"
            disabled={rotating || loading || (touched && invalid)}
          >
            {rotating ? 'Rotating…' : 'Rotate & reveal server seed'}
          </button>
        </form>

        <section className="mj-pf__verify">
          <h3 className="mj-pf__title">{t('fair.verifier')}</h3>
          <p className="mj-pf__sub">
            Paste a revealed server seed, your client seed, and the nonce to recompute a round outcome.
          </p>
          <div className="mj-pf__item">
            <span className="mj-pf__key">{t('fair.revealedServerSeed')}</span>
            <input
              className="mj-pf__input"
              value={verifierServerSeed}
              onChange={(event) => setVerifierServerSeed(event.target.value)}
              placeholder={t('fair.revealedPlaceholder')}
            />
          </div>
          <div className="mj-pf__item">
            <span className="mj-pf__key">{t('fair.clientSeed')}</span>
            <input
              className="mj-pf__input"
              value={verifierClientSeed}
              onChange={(event) => setVerifierClientSeed(event.target.value)}
            />
          </div>
          <div className="mj-pf__item">
            <span className="mj-pf__key">{t('fair.nonce')}</span>
            <input
              className="mj-pf__input"
              value={verifierNonce}
              onChange={(event) => setVerifierNonce(event.target.value)}
              type="number"
              min="0"
            />
          </div>
          <div className="mj-pf__item">
            <span className="mj-pf__key">{t('fair.game')}</span>
            <select
              className="mj-pf__input"
              value={verifierGame}
              onChange={(event) =>
                setVerifierGame(event.target.value as VerifiableGame)
              }
            >
              {VERIFIABLE_GAMES.map((game) => (
                <option key={game.id} value={game.id}>
                  {game.label}
                </option>
              ))}
            </select>
          </div>
          {verifierGame === 'MINES' && (
            <div className="mj-pf__item">
              <span className="mj-pf__key">{t('fair.minesInPlay')}</span>
              <input
                className="mj-pf__input"
                value={verifierMines}
                onChange={(event) => setVerifierMines(event.target.value)}
                type="number"
                min="1"
                max="24"
              />
            </div>
          )}
          <button
            type="button"
            className="mj-pf__submit"
            onClick={verifyOutcome}
          >
            {t('fair.verifyOutcome')}
          </button>

          {verificationError && (
            <p className="mj-pf__err" role="alert">
              {verificationError}
            </p>
          )}
          {verificationResult && (
            <p className="mj-pf__warn">{verificationResult}</p>
          )}
          {computedOutcome && (
            <p className="mj-pf__note">{t('fair.computedOutcome', { outcome: computedOutcome })}</p>
          )}
        </section>
      </div>
    </div>,
    document.body
  );
}

export default ProvablyFairModal;
