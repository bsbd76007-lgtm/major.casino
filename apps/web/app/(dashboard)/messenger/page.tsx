'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { MessageIcon, ShieldCheckIcon } from '@/components/icons/ui';
import { ApiError, apiJson } from '@/lib/api';
import { messengerArt } from '@/lib/art/illustrations';
import { decryptText, deviceKeys, encryptText, safetyNumber } from '@/lib/messengerCrypto';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

interface Peer {
  handle: string;
  username: string | null;
  publicKey: string | null;
}

interface WireMessage {
  id: string;
  mine: boolean;
  peer: Peer;
  senderKey: string;
  recipientKey: string;
  ciphertext: string;
  iv: string;
  expiresAt: string | null;
  createdAt: string;
}

interface ShownMessage extends WireMessage {
  text: string | null;
}

const POLL_MS = 4000;
const TTLS = [0, 60, 3600, 86400, 604800] as const;

// A stable colour per address, so a contact is recognisable down the list.
const AVATARS = ['#1f57d6', '#22805e', '#7d4fc9', '#a8662a', '#b83a5e', '#2b7f99'];
function Avatar({ name }: { name: string }) {
  const hash = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return (
    <span className="msg-avatar" style={{ background: AVATARS[hash % AVATARS.length] }} aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

const STYLE_ID = 'mj-messenger-styles';
const CSS = `
.msg-hero { display: grid; grid-template-columns: minmax(0, 1fr) 260px; align-items: center; gap: 24px; margin: 0 0 12px;
  padding: 0 0 0 24px; overflow: hidden; background: #0d1230; border: 1px solid #232a5c; border-radius: var(--mj-r-lg); }
.msg-hero h1 { margin: 0 0 8px; color: #fff; }
.msg-hero p { margin: 0; font-size: 14px; line-height: 1.55; color: rgba(255, 255, 255, .78); }
.msg-hero p + p { margin-top: 4px; }
.msg-hero a { color: #9cc0ff; }
.msg-hero code { font-family: var(--mj-num); color: #fff; }
.msg-hero__art, .msg-hero__art svg { display: block; width: 100%; height: 146px; }
.msg-secure { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 8px; font-size: 11px; font-weight: 800;
  letter-spacing: .12em; text-transform: uppercase; color: #5fd39a; }
.msg-avatar { display: grid; flex: none; place-items: center; width: 32px; height: 32px; font-size: 13px; font-weight: 800;
  color: #fff; border-radius: var(--mj-r-pill); }
.msg-empty { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  padding: 32px 24px; text-align: center; }
.msg-empty__icon { display: grid; place-items: center; width: 56px; height: 56px; color: #fff; background: var(--mj-accent-deep);
  border-radius: var(--mj-r-pill); }
.msg-empty b { font-size: 15px; color: var(--mj-text); }
.msg-empty p { max-width: 380px; margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--mj-muted); }
.msg { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 12px; }
.msg-list, .msg-thread { background: var(--mj-panel); border: 1px solid var(--mj-line); border-radius: var(--mj-r-lg); }
.msg-list { display: flex; flex-direction: column; gap: 8px; padding: 12px; align-self: start; }
.msg-peer { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 8px 10px; font: inherit; font-size: 13.5px; font-weight: 600; text-align: left; color: var(--mj-text);
  background: transparent; border: 0; border-radius: var(--mj-r); cursor: pointer; overflow: hidden; text-overflow: ellipsis; }
.msg-peer:hover, .msg-peer[aria-current="true"] { background: var(--mj-hover); }
.msg-input { width: 100%; box-sizing: border-box; padding: 8px 10px; font: inherit; font-size: 16px; color: var(--mj-text);
  background: var(--mj-sunken); border: 1px solid var(--mj-line); border-radius: var(--mj-r); }
.msg-thread { display: flex; flex-direction: column; min-height: 460px; }
.msg-head { display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: 2px 10px; align-items: center; padding: 12px 16px;
  border-bottom: 1px solid var(--mj-line); }
.msg-head .msg-note { grid-column: 1 / -1; margin-top: 4px; }
.msg-head b { display: block; font-size: 15px; color: var(--mj-text); }
.msg-head small { font-family: var(--mj-num); font-size: 12px; color: var(--mj-muted); }
.msg-body { display: flex; flex-direction: column; gap: 6px; flex: 1; max-height: 56vh; padding: 12px 16px; overflow-y: auto; }
.msg-bubble { align-self: flex-start; max-width: 80%; padding: 8px 10px; font-size: 14px; line-height: 1.4; overflow-wrap: anywhere;
  color: var(--mj-text); background: var(--mj-panel-2); border-radius: var(--mj-r-lg); }
.msg-bubble--mine { align-self: flex-end; color: var(--mj-on-accent); background: var(--mj-accent-deep); }
.msg-bubble small { display: block; margin-top: 2px; font-size: 11px; opacity: .7; }
.msg-compose { display: flex; gap: 8px; flex-wrap: wrap; padding: 12px; border-top: 1px solid var(--mj-line); }
.msg-compose .msg-input { flex: 1 1 200px; }
.msg-compose select { padding: 8px; font: inherit; font-size: 14px; color: var(--mj-text); background: var(--mj-sunken);
  border: 1px solid var(--mj-line); border-radius: var(--mj-r); }
.msg-note { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--mj-muted); }
.msg-err { margin: 0; padding: 0 16px 8px; font-size: 13px; color: #ef4444; }
@media (max-width: 760px) {
  .msg { grid-template-columns: minmax(0, 1fr); }
  .msg-hero { grid-template-columns: minmax(0, 1fr); padding: 16px; }
  .msg-hero__art { display: none; }
}
`;

export default function MessengerPage() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();

  const [supported, setSupported] = useState(true);
  const [myHandle, setMyHandle] = useState('');
  const [messages, setMessages] = useState<ShownMessage[]>([]);
  const [active, setActive] = useState<Peer | null>(null);
  const [address, setAddress] = useState('');
  const [draft, setDraft] = useState('');
  const [ttl, setTtl] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [safety, setSafety] = useState('');
  const keysRef = useRef<{ pair: CryptoKeyPair; publicKey: string } | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  // Decrypting is repeated every poll otherwise; a message's text never changes.
  const textCache = useRef(new Map<string, string | null>());

  const refresh = useCallback(async () => {
    const keys = keysRef.current;
    if (!keys) return;
    const { messages: wire } = await apiJson<{ messages: WireMessage[] }>('api/messenger/messages');
    const shown = await Promise.all(
      wire.map(async (m) => {
        if (!textCache.current.has(m.id)) {
          const other = m.mine ? m.recipientKey : m.senderKey;
          const own = m.mine ? m.senderKey : m.recipientKey;
          let text: string | null = null;
          if (own === keys.publicKey) {
            try {
              text = await decryptText(keys.pair.privateKey, other, m.ciphertext, m.iv);
            } catch {
              text = null;
            }
          }
          textCache.current.set(m.id, text);
        }
        return { ...m, text: textCache.current.get(m.id) ?? null };
      })
    );
    setMessages(shown);
  }, []);

  useEffect(() => {
    if (typeof indexedDB === 'undefined' || !crypto?.subtle) {
      setSupported(false);
      return;
    }
    let timer = 0;
    let live = true;
    void (async () => {
      let keys;
      try {
        keys = await deviceKeys();
      } catch {
        if (live) setSupported(false);
        return;
      }
      keysRef.current = keys;
      try {
        const { handle } = await apiJson<{ handle: string }>('api/messenger/key', {
          method: 'PUT',
          body: JSON.stringify({ publicKey: keys.publicKey }),
        });
        if (!live) return;
        setMyHandle(handle);
        await refresh();
        timer = window.setInterval(() => void refresh().catch(() => {}), POLL_MS);
      } catch {
        // The browser is fine here; the request failed.
        if (live) setError(t('messenger.loadFailed'));
      }
    })();
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [refresh]);

  const peers = useMemo(() => {
    const seen = new Map<string, Peer>();
    for (const m of messages) seen.set(m.peer.handle, m.peer);
    return [...seen.values()].reverse();
  }, [messages]);

  const thread = useMemo(
    () => (active ? messages.filter((m) => m.peer.handle === active.handle) : []),
    [messages, active]
  );

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [thread.length]);

  useEffect(() => {
    const mine = keysRef.current?.publicKey;
    if (!active?.publicKey || !mine) {
      setSafety('');
      return;
    }
    void safetyNumber(mine, active.publicKey).then(setSafety);
  }, [active]);

  const openAddress = async () => {
    setError(null);
    try {
      const peer = await apiJson<Peer>(`api/messenger/lookup?address=${encodeURIComponent(address)}`);
      setActive(peer);
      setAddress('');
    } catch {
      setError(t('messenger.notFound'));
    }
  };

  const send = async () => {
    const keys = keysRef.current;
    const text = draft.trim();
    if (!keys || !active || !text) return;
    setError(null);
    try {
      // The key is fetched fresh, so a message isn't encrypted to an old one.
      const peer = await apiJson<Peer>(`api/messenger/lookup?address=${encodeURIComponent(active.handle)}`);
      if (peer.publicKey !== active.publicKey) setActive(peer);
      const { ciphertext, iv } = await encryptText(keys.pair.privateKey, peer.publicKey!, text);
      await apiJson('api/messenger/messages', {
        method: 'POST',
        body: JSON.stringify({
          to: peer.handle,
          ciphertext,
          iv,
          senderKey: keys.publicKey,
          recipientKey: peer.publicKey,
          ttlSeconds: ttl || null,
        }),
      });
      setDraft('');
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError && err.message === 'key_changed' ? t('messenger.keyChanged') : t('messenger.failed'));
    }
  };

  if (!supported) return <p className="info__lede">{t('messenger.notSupported')}</p>;

  return (
    <div className="doc" style={{ maxWidth: 980 }}>
      <header className="msg-hero">
        <div>
          <span className="msg-secure">
            <ShieldCheckIcon size={14} />
            {t('messenger.secure')}
          </span>
          <h1 className="info__title">{t('messenger.title')}</h1>
          <p>
            {t('messenger.yourAddress')}: <code>{myHandle ? `@${myHandle}` : '…'}</code>
          </p>
          <p>
            <Link href="/about-messenger">{t('messenger.about')}</Link>
          </p>
        </div>
        <span className="msg-hero__art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: messengerArt() }} />
      </header>

      <div className="msg">
        <div className="msg-list">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void openAddress();
            }}
          >
            <input
              className="msg-input"
              value={address}
              placeholder={t('messenger.newChat')}
              aria-label={t('messenger.newChat')}
              autoCapitalize="none"
              onChange={(e) => setAddress(e.target.value)}
            />
          </form>
          {peers.map((peer) => (
            <button
              type="button"
              key={peer.handle}
              className="msg-peer"
              aria-current={active?.handle === peer.handle}
              onClick={() => setActive(peer)}
            >
              <Avatar name={peer.username ?? peer.handle} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>@{peer.username ?? peer.handle}</span>
            </button>
          ))}
          {peers.length === 0 && <p className="msg-note">{t('messenger.empty')}</p>}
        </div>

        <div className="msg-thread">
          {active && (
            <>
              <div className="msg-head">
                <Avatar name={active.username ?? active.handle} />
                <div style={{ minWidth: 0 }}>
                  <b>@{active.username ?? active.handle}</b>
                  {safety && (
                    <small title={t('messenger.safetyHint')}>
                      {t('messenger.safety')}: {safety}
                    </small>
                  )}
                </div>
                <p className="msg-note">{t('messenger.safetyHint')}</p>
              </div>
              <div className="msg-body" ref={bodyRef}>
                {thread.map((m) => (
                  <div key={m.id} className={m.mine ? 'msg-bubble msg-bubble--mine' : 'msg-bubble'}>
                    {m.text ?? t('messenger.unreadable')}
                    {m.expiresAt && (
                      <small>{t('messenger.expires', { when: new Date(m.expiresAt).toLocaleString() })}</small>
                    )}
                  </div>
                ))}
              </div>
              {error && <p className="msg-err">{error}</p>}
              <form
                className="msg-compose"
                onSubmit={(event) => {
                  event.preventDefault();
                  void send();
                }}
              >
                <input
                  className="msg-input"
                  value={draft}
                  maxLength={2000}
                  placeholder={t('messenger.placeholder')}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <select
                  aria-label={t('messenger.ttl')}
                  value={ttl}
                  onChange={(e) => setTtl(Number(e.target.value))}
                >
                  {TTLS.map((value) => (
                    <option key={value} value={value}>
                      {t('messenger.ttl')}: {t(value ? `messenger.ttl${value}` : 'messenger.ttlOff')}
                    </option>
                  ))}
                </select>
                <button type="submit" className="info__cta" disabled={!draft.trim()}>
                  {t('messenger.send')}
                </button>
              </form>
            </>
          )}
          {!active && error && <p className="msg-err" style={{ paddingTop: 12 }}>{error}</p>}
          {!active && (
            <div className="msg-empty">
              <span className="msg-empty__icon">
                <MessageIcon size={24} />
              </span>
              <b>{t('messenger.pickTitle')}</b>
              <p>{t('messenger.pickText')}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
