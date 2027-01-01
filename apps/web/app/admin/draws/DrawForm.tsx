'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { adminFetch } from '@/lib/adminClient';

// Holding a draw picks winners from real wagers in the period and publishes
// them straight away, so the form asks for one explicit confirmation.
export function DrawForm() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [prizes, setPrizes] = useState('');
  const [kind, setKind] = useState<'wager' | 'mega'>('wager');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const prizeList = prizes.split('\n').map((p) => p.trim()).filter(Boolean);
  const ready = title.trim() && startsAt && endsAt && prizeList.length > 0;

  const hold = async () => {
    if (!window.confirm(`Hold "${title}" now with ${kind === 'mega' ? 'Mega tickets' : 'wager tickets'} and publish ${prizeList.length} winner(s)? This cannot be undone.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await adminFetch('/api/admin/draws', {
        method: 'POST',
        body: JSON.stringify({
          title,
          kind,
          startsAt: new Date(`${startsAt}T00:00:00Z`).toISOString(),
          endsAt: new Date(`${endsAt}T00:00:00Z`).toISOString(),
          prizes: prizeList,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
        setMessage(String(body.detail ?? body.error ?? 'Draw failed'));
        return;
      }
      setTitle('');
      setPrizes('');
      setMessage('Draw held and published.');
      router.refresh();
    } catch {
      setMessage('Could not reach the admin API.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="metric" style={{ marginBottom: 16 }}>
      <h2 className="metric__label">Hold a draw</h2>
      <div style={{ display: 'grid', gap: 8, maxWidth: 480 }}>
        <label>
          Title
          <input className="dash__input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Tickets
          <select className="dash__input" value={kind} onChange={(e) => setKind(e.target.value as 'wager' | 'mega')}>
            <option value="wager">By wager (Urus giveaway)</option>
            <option value="mega">Mega tickets (Chicken Road completions)</option>
          </select>
        </label>
        <label>
          Period start (UTC)
          <input className="dash__input" type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        </label>
        <label>
          Period end (UTC, must be in the past)
          <input className="dash__input" type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        </label>
        <label>
          Prizes, one per line, first prize first
          <textarea className="dash__input" rows={4} value={prizes} onChange={(e) => setPrizes(e.target.value)} />
        </label>
        <button type="button" className="dash__cta" disabled={!ready || busy} onClick={() => void hold()}>
          {busy ? 'Drawing…' : 'Hold draw'}
        </button>
        {message && <p role="status">{message}</p>}
      </div>
    </section>
  );
}
