'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { adminFetch } from '@/lib/adminClient';

// A rank left blank cannot use the code.
export function PromoCodeForm({ ranks, cap }: { ranks: string[]; cap: string }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [bonuses, setBonuses] = useState<Record<string, string>>({});
  const [maxRedemptions, setMaxRedemptions] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const rankBonuses = Object.fromEntries(Object.entries(bonuses).filter(([, value]) => value.trim()));
  const ready = code.trim() && Object.keys(rankBonuses).length > 0;

  const create = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await adminFetch('/api/admin/promocodes', {
        method: 'POST',
        body: JSON.stringify({
          code,
          rankBonuses,
          maxRedemptions: maxRedemptions ? Number(maxRedemptions) : null,
          expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59Z`).toISOString() : null,
          note: note || null,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
        setMessage(String(body.detail ?? body.error ?? 'Could not create the code'));
        return;
      }
      setCode('');
      setBonuses({});
      setMaxRedemptions('');
      setExpiresAt('');
      setNote('');
      setMessage(`Created ${String(body.code)}.`);
      router.refresh();
    } catch {
      setMessage('Could not reach the admin API.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="metric" style={{ marginBottom: 16 }}>
      <h2 className="metric__label">New promo code</h2>
      <div style={{ display: 'grid', gap: 8, maxWidth: 480 }}>
        <label>
          Code
          <input className="dash__input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        </label>
        <p style={{ margin: 0 }}>
          Revshare points added per rank. Leave a rank blank to exclude it. A player&apos;s total stops at {cap}%.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {ranks.map((rank) => (
            <label key={rank}>
              {rank}
              <input
                className="dash__input"
                inputMode="decimal"
                placeholder="+%"
                value={bonuses[rank] ?? ''}
                onChange={(e) => setBonuses((prev) => ({ ...prev, [rank]: e.target.value.replace(/[^\d.]/g, '') }))}
              />
            </label>
          ))}
        </div>
        <label>
          Maximum redemptions (blank for unlimited)
          <input className="dash__input" inputMode="numeric" value={maxRedemptions} onChange={(e) => setMaxRedemptions(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label>
          Last valid day, UTC (blank for no expiry)
          <input className="dash__input" type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </label>
        <label>
          Note (admins only)
          <input className="dash__input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="button" className="dash__cta" disabled={!ready || busy} onClick={() => void create()}>
          {busy ? 'Creating…' : 'Create code'}
        </button>
        {message && <p role="status">{message}</p>}
      </div>
    </section>
  );
}

export function PromoCodeToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const toggle = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await adminFetch(`/api/admin/promocodes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !active }),
      });
      if (!response.ok) {
        setMessage(`Failed (${response.status})`);
        return;
      }
      router.refresh();
    } catch {
      setMessage('Could not reach the admin API.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="dash__cta" disabled={busy} onClick={() => void toggle()}>
        {active ? 'Turn off' : 'Turn on'}
      </button>
      {message && <span role="status"> {message}</span>}
    </>
  );
}
