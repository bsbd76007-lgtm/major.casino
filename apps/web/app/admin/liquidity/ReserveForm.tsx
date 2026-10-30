'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminFetch } from '@/lib/adminClient';

const DECIMAL = /^\d{1,10}(\.\d{1,2})?$/;

export function ReserveForm({ reserve, updatedAt }: { reserve: string; updatedAt: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(reserve);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const valid = DECIMAL.test(value);

  const save = async () => {
    setIsBusy(true);
    setMessage(null);
    try {
      const response = await adminFetch('/api/admin/liquidity/reserve', {
        method: 'PUT',
        body: JSON.stringify({ reserve: value }),
      });
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
        setMessage({ tone: 'err', text: String(body.detail ?? body.error ?? 'Save failed') });
        return;
      }
      setMessage({ tone: 'ok', text: 'Reserve saved.' });
      router.refresh();
    } catch {
      setMessage({ tone: 'err', text: 'Could not reach the admin API.' });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="metric" style={{ marginBottom: 16 }}>
      <h2 className="metric__label">Cash reserve</h2>
      <p className="metric__note">
        Cash you actually hold to pay players: payment-provider balances plus treasury wallets.
        Update it whenever you top up or sweep funds.
      </p>
      <div className="drawer__row" style={{ marginTop: 8 }}>
        <input
          className="ainput"
          inputMode="decimal"
          aria-label="Cash reserve in USD"
          value={value}
          onChange={(e) => setValue(e.target.value.trim())}
        />
        <button
          type="button"
          className="abtn abtn--primary"
          disabled={isBusy || !valid}
          onClick={save}
        >
          {isBusy ? 'Saving…' : 'Save reserve'}
        </button>
      </div>
      <p className="metric__note">
        {updatedAt ? `Last set ${new Date(updatedAt).toLocaleString()}` : 'Never set'}
      </p>
      {message && (
        <p className={`drawer__msg drawer__msg--${message.tone}`} role="alert">
          {message.text}
        </p>
      )}
    </section>
  );
}
