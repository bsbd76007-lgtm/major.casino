'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  USERNAME,
  normalizeUsername,
  usernamePrice,
  usernameProblem,
  type UsernameProblem,
} from '@major/shared/username';

import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { ApiError, apiJson } from '@/lib/api';
import { openPanel } from '@/lib/appPanels';
import { compareDecimal, formatDecimalString, isDecimalString } from '@/lib/decimal';
import { sfx } from '@/lib/sound';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface Quote {
  name: string;
  problem: UsernameProblem | null;
  available: boolean;
  price: string;
}

interface Owned {
  name: string;
  price: string;
  createdAt: string;
}

const STYLE_ID = 'mj-usernames-styles';
const CSS = `
.usn { display: flex; flex-direction: column; gap: 24px; max-width: 1080px; }
.usn-hero { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 24px;
  padding: 24px; background: var(--mj-panel); border: 2px solid var(--mj-line-2);
  border-radius: var(--mj-r-lg); }
.usn-kicker { display: inline-block; margin: 0 0 12px; padding: 4px 8px; font-size: 11px; font-weight: 800;
  letter-spacing: .12em; text-transform: uppercase; color: var(--mj-on-accent);
  background: var(--mj-accent-deep); border-radius: 2px; }
.usn-hero h1 { margin: 0 0 12px; font-size: 28px; line-height: 1.15; }
.usn-hero p { margin: 0 0 12px; font-size: 14.5px; line-height: 1.6; color: var(--mj-muted); }
.usn-scarce { padding: 10px 12px; font-size: 13.5px !important; color: var(--mj-text) !important;
  border-left: 3px solid var(--mj-gold); background: var(--mj-panel-2); }

.usn-search { display: flex; flex-direction: column; gap: 10px; padding: 20px;
  background: #0b0c10; border: 2px solid var(--mj-accent-deep); border-radius: var(--mj-r-lg);
  box-shadow: 6px 6px 0 #0d2a6b; align-self: start; }
.usn-search label { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase;
  color: var(--mj-muted); }
.usn-field { display: flex; align-items: center; gap: 2px; padding: 0 12px; background: var(--mj-sunken);
  border: 1px solid var(--mj-line); border-radius: var(--mj-r); }
.usn-field:focus-within { border-color: var(--mj-accent); box-shadow: var(--mj-ring); }
.usn-at { font-family: var(--mj-num); font-size: 22px; font-weight: 700; color: var(--mj-accent); }
.usn-input { flex: 1; min-width: 0; padding: 12px 0; font-family: var(--mj-num); font-size: 22px;
  font-weight: 700; color: var(--mj-text); background: transparent; border: 0; outline: none; }
.usn-status { min-height: 20px; font-size: 13.5px; font-weight: 600; }
.usn-status--ok { color: #22c55e; }
.usn-status--bad { color: #ef4444; }
.usn-buy { padding: 12px 16px; font: inherit; font-size: 15px; font-weight: 800; color: var(--mj-on-accent);
  background: var(--mj-accent-deep); border: 0; border-radius: var(--mj-r); cursor: pointer; }
.usn-buy:hover:not(:disabled) { background: var(--mj-accent-mid); }
.usn-buy:disabled { opacity: .5; cursor: not-allowed; }
.usn-done { padding: 12px; font-weight: 700; color: #052e16; background: #22c55e; border: 2px solid #052e16;
  border-radius: 3px; box-shadow: 4px 4px 0 #052e16; transform: rotate(-1deg); }

.usn-h2 { margin: 0 0 12px; font-size: 18px; }
.usn-prices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.usn-price { position: relative; padding: 20px; background: var(--mj-panel); border: 2px solid var(--mj-line-2);
  border-radius: var(--mj-r-lg); }
.usn-price--short { background: var(--mj-gold); color: #1c1405; border-color: #1c1405; box-shadow: 6px 6px 0 #1c1405; }
.usn-price b { display: block; font-family: var(--mj-display); font-size: 40px; line-height: 1; }
.usn-price span { display: block; margin-top: 8px; font-size: 14px; font-weight: 700; }
.usn-price small { display: block; margin-top: 4px; font-size: 12.5px; opacity: .75; }
.usn-price__eg { position: absolute; top: 16px; right: 16px; font-family: var(--mj-num); font-size: 13px;
  font-weight: 700; opacity: .7; }

.usn-rules { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0; padding: 0;
  list-style: none; }
.usn-rules li { padding: 12px; font-size: 13px; line-height: 1.5; color: var(--mj-muted);
  background: var(--mj-panel); border: 1px dashed var(--mj-line-2); border-radius: var(--mj-r); }

.usn-teaser { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 24px; align-items: center;
  padding: 24px; background: #0e1730; border-radius: var(--mj-r-lg); }
.usn-phone { width: 100%; max-width: 300px; margin: 0 auto; padding: 10px; background: #05070d;
  border: 2px solid #26324f; border-radius: 28px; }
.usn-screen { display: flex; flex-direction: column; height: 440px; overflow: hidden; background: #0f1422;
  border-radius: 20px; }
.usn-chat-head { display: flex; align-items: center; gap: 10px; padding: 12px; background: #161d33; }
.usn-avatar { display: grid; place-items: center; width: 36px; height: 36px; font-weight: 800; color: #fff;
  background: #1f57d6; border-radius: 50%; }
.usn-chat-head b { display: block; font-size: 14px; color: #fff; }
.usn-chat-head small { font-size: 11.5px; color: #22c55e; }
.usn-msgs { display: flex; flex-direction: column; gap: 8px; flex: 1; padding: 12px; }
.usn-msg { max-width: 82%; padding: 8px 10px; font-size: 13px; line-height: 1.4; color: #e8ecf6;
  background: #1c2440; border-radius: 12px 12px 12px 4px; }
.usn-msg--me { align-self: flex-end; background: #1f57d6; color: #fff; border-radius: 12px 12px 4px 12px; }
.usn-msg--tip { align-self: flex-end; font-weight: 700; color: #052e16; background: #22c55e;
  border-radius: 12px 12px 4px 12px; }
.usn-msg--win { padding: 10px; font-weight: 700; color: #1c1405; background: #e0b055; border: 2px solid #1c1405; }
.usn-chat-input { margin: 8px; padding: 10px 12px; font-size: 13px; color: #6a7390; background: #161d33;
  border-radius: 20px; }
.usn-features { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 0;
  padding: 0; list-style: none; }
.usn-features li { padding: 16px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.08);
  border-radius: var(--mj-r); }
.usn-features b { display: block; margin-bottom: 4px; color: #fff; }
.usn-features span { font-size: 13px; line-height: 1.5; color: #a9b3cf; }
.usn-teaser h2 { margin: 0 0 8px; color: #fff; }
.usn-teaser > div > p { margin: 0 0 16px; color: #a9b3cf; }

.usn-mine { display: flex; flex-wrap: wrap; gap: 10px; margin: 0; padding: 0; list-style: none; }
.usn-mine li { padding: 10px 14px; background: var(--mj-panel); border: 2px solid var(--mj-accent-deep);
  border-radius: var(--mj-r); }
.usn-mine b { display: block; font-family: var(--mj-num); font-size: 16px; color: var(--mj-text); }
.usn-mine small { font-size: 12px; color: var(--mj-muted); }
.usn-note { margin: 0; font-size: 12px; line-height: 1.6; color: var(--mj-dim); }

@media (max-width: 900px) {
  .usn-hero, .usn-teaser { grid-template-columns: minmax(0, 1fr); padding: 16px; }
  .usn-rules { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
  .usn-prices, .usn-features { grid-template-columns: minmax(0, 1fr); }
  .usn-hero h1 { font-size: 22px; }
}
`;

const CHECK_DELAY_MS = 350;

export default function UsernamesPage() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const { token, balance } = useGameSocket();

  const [input, setInput] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [checking, setChecking] = useState(false);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bought, setBought] = useState<string | null>(null);
  const [mine, setMine] = useState<Owned[]>([]);
  const seq = useRef(0);

  const name = normalizeUsername(input);
  // The rules run locally first so a typo answers instantly; availability
  // is the server's to say.
  const localProblem = name ? usernameProblem(name) : null;

  const loadMine = useCallback(() => {
    if (!token) return;
    apiJson<{ usernames: Owned[] }>('api/usernames/mine')
      .then((body) => setMine(body.usernames))
      .catch(() => {});
  }, [token]);

  useEffect(loadMine, [loadMine]);

  useEffect(() => {
    setError(null);
    setBought(null);
    if (!name || localProblem) {
      setQuote(null);
      return;
    }
    const id = ++seq.current;
    setChecking(true);
    const timer = window.setTimeout(() => {
      apiJson<Quote>(`api/usernames/check?name=${encodeURIComponent(name)}`)
        .then((body) => {
          if (id === seq.current) setQuote(body);
        })
        .catch(() => {})
        .finally(() => {
          if (id === seq.current) setChecking(false);
        });
    }, CHECK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [name, localProblem]);

  const price = name ? usernamePrice(name) : USERNAME.priceStandard;
  const affordable =
    balance.balance !== null && isDecimalString(balance.balance)
      ? compareDecimal(balance.balance, price) >= 0
      : false;
  const canBuy = Boolean(token) && quote?.available === true && !localProblem && affordable && !buying;

  const buy = async () => {
    if (!canBuy) return;
    setBuying(true);
    setError(null);
    sfx('bet');
    try {
      await apiJson('api/usernames', { method: 'POST', body: JSON.stringify({ name }) });
      setBought(name);
      setQuote({ name, problem: null, available: false, price });
      sfx('win');
      loadMine();
    } catch (err) {
      const code = err instanceof ApiError ? err.message : '';
      setError(
        code === 'username_taken'
          ? t('usernames.taken', { name })
          : code === 'insufficient_funds'
            ? t('usernames.noFunds')
            : t('gameUi.errorGeneric')
      );
      if (code === 'username_taken') setQuote({ name, problem: null, available: false, price });
    } finally {
      setBuying(false);
    }
  };

  let status: { text: string; ok: boolean } | null = null;
  if (bought === name && name) status = null;
  else if (localProblem) status = { text: t(`usernames.problem_${localProblem}`), ok: false };
  else if (quote && quote.name === name) {
    status = quote.available
      ? { text: t('usernames.available', { name }), ok: true }
      : { text: t('usernames.taken', { name }), ok: false };
  }

  return (
    <div className="usn">
      <section className="usn-hero">
        <div>
          <span className="usn-kicker">{t('usernames.kicker')}</span>
          <h1>{t('usernames.title')}</h1>
          <p>{t('usernames.lede')}</p>
          <p className="usn-scarce">{t('usernames.scarcity')}</p>
        </div>

        <form
          className="usn-search"
          onSubmit={(event) => {
            event.preventDefault();
            void buy();
          }}
        >
          <label htmlFor="usn-name">{t('usernames.searchLabel')}</label>
          <div className="usn-field">
            <span className="usn-at" aria-hidden="true">@</span>
            <input
              id="usn-name"
              className="usn-input"
              value={input}
              maxLength={USERNAME.maxLength + 1}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t('usernames.placeholder')}
              onChange={(event) => setInput(event.target.value.replace(/\s/g, ''))}
            />
          </div>
          <p className={`usn-status${status ? (status.ok ? ' usn-status--ok' : ' usn-status--bad') : ''}`} role="status">
            {checking && !status ? '…' : status?.text ?? ''}
          </p>

          {bought === name && name ? (
            <div className="usn-done">{t('usernames.bought', { name })}</div>
          ) : !token ? (
            <a className="usn-buy" href="/login?next=/usernames" style={{ textAlign: 'center' }}>
              {t('usernames.signIn')}
            </a>
          ) : quote?.available && !affordable ? (
            <button type="button" className="usn-buy" onClick={() => openPanel('deposit')}>
              {t('usernames.deposit')}
            </button>
          ) : (
            <button type="submit" className="usn-buy" disabled={!canBuy}>
              {buying ? t('usernames.buying') : t('usernames.buy', { price: formatDecimalString(price, 0) })}
            </button>
          )}
          {error && <p className="usn-status usn-status--bad">{error}</p>}
        </form>
      </section>

      <section>
        <h2 className="usn-h2">{t('usernames.pricesTitle')}</h2>
        <div className="usn-prices">
          <div className="usn-price usn-price--short">
            <span className="usn-price__eg">@abcd</span>
            <b>${formatDecimalString(USERNAME.priceShort, 0)}</b>
            <span>{t('usernames.priceShort')}</span>
            <small>{t('usernames.priceShortNote')} · {t('usernames.oneTime')}</small>
          </div>
          <div className="usn-price">
            <span className="usn-price__eg">@abcde…</span>
            <b>${formatDecimalString(USERNAME.priceStandard, 0)}</b>
            <span>{t('usernames.priceStandard')}</span>
            <small>{t('usernames.priceStandardNote')} · {t('usernames.oneTime')}</small>
          </div>
        </div>
      </section>

      <section>
        <h2 className="usn-h2">{t('usernames.rulesTitle')}</h2>
        <ul className="usn-rules">
          {[1, 2, 3, 4].map((n) => (
            <li key={n}>{t(`usernames.rule${n}`)}</li>
          ))}
        </ul>
      </section>

      <section className="usn-teaser">
        <div className="usn-phone" aria-hidden="true">
          <div className="usn-screen">
            <div className="usn-chat-head">
              <span className="usn-avatar">A</span>
              <span>
                <b>@{bought ?? (name && !localProblem ? name : 'alex')}</b>
                <small>{t('usernames.chatOnline')}</small>
              </span>
            </div>
            <div className="usn-msgs">
              <span className="usn-msg">{t('usernames.chatMsg1')}</span>
              <span className="usn-msg usn-msg--win">{t('usernames.chatWin')}</span>
              <span className="usn-msg usn-msg--me">{t('usernames.chatMsg2')}</span>
              <span className="usn-msg">{t('usernames.chatMsg3')}</span>
              <span className="usn-msg usn-msg--tip">{t('usernames.chatTip')}</span>
            </div>
            <div className="usn-chat-input">{t('usernames.chatInput')}</div>
          </div>
        </div>
        <div>
          <h2>{t('usernames.teaserTitle')}</h2>
          <p>{t('usernames.teaserLede')}</p>
          <ul className="usn-features">
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>
                <b>{t(`usernames.feature${n}Title`)}</b>
                <span>{t(`usernames.feature${n}Body`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {token && (
        <section>
          <h2 className="usn-h2">{t('usernames.mineTitle')}</h2>
          {mine.length === 0 ? (
            <p className="usn-note">{t('usernames.mineEmpty')}</p>
          ) : (
            <ul className="usn-mine">
              {mine.map((owned) => (
                <li key={owned.name}>
                  <b>@{owned.name}</b>
                  <small>{t('usernames.boughtFor', { price: formatDecimalString(owned.price, 0) })}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <p className="usn-note">{t('usernames.note')}</p>
    </div>
  );
}
