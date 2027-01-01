'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { ApiError } from '@/lib/api';
import { adminJson } from '@/lib/adminClient';
import { preparePicture } from '@/lib/adminPicture';
import { ratePercent, type Bonus } from '@/lib/bonuses';
import { API_URL } from '@/lib/endpoints';

const LABEL = { display: 'grid', gap: 4 } as const;

const NOTES: Record<Bonus['kind'], string> = {
  deposit:
    'Pays real bonus money on that deposit. Players must bet 20× the bonus before they can withdraw it. A change applies to every deposit confirmed after you save, including invoices already open.',
  friday:
    'Pays real cash on Fridays. It never pays more than half of what the player lost that week, and a player’s first five deposits don’t count.',
  card: 'Shows information only: it does not pay players anything by itself.',
};

// Adds a bonus of the given kind, or edits the one passed in.
export function BonusForm({ kind, bonus }: { kind: Bonus['kind']; bonus?: Bonus }) {
  const router = useRouter();
  const initial = {
    nameEn: bonus?.name.en ?? '',
    nameRu: bonus?.name.ru ?? '',
    textEn: bonus?.text.en ?? '',
    textRu: bonus?.text.ru ?? '',
    deposit: String(bonus?.deposit ?? ''),
    percent: bonus?.rate ? ratePercent(bonus.rate) : '',
    cap: bonus?.cap ?? '',
    link: bonus?.link ?? '',
    active: bonus?.active ?? true,
  };
  const [form, setForm] = useState(initial);
  const [removeImage, setRemoveImage] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const set = (key: keyof typeof form, value: string | boolean) => setForm((prev) => ({ ...prev, [key]: value }));
  const field = (
    key: Exclude<keyof typeof form, 'active'>,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {}
  ) => (
    <label style={LABEL}>
      {label}
      <input className="dash__input" value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </label>
  );
  const area = (key: 'textEn' | 'textRu', label: string) => (
    <label style={LABEL}>
      {label}
      <textarea
        className="dash__input"
        rows={3}
        maxLength={500}
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
      />
    </label>
  );

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await work());
      router.refresh();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Could not reach the admin API.');
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const file = fileRef.current?.files?.[0];
      let image: string | undefined;
      if (file) {
        try {
          image = await preparePicture(file);
        } catch {
          return 'That picture could not be read. Try a JPG or PNG.';
        }
      }
      await adminJson(bonus ? `/api/admin/bonuses/${bonus.id}` : '/api/admin/bonuses', {
        method: bonus ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...form, kind, link: form.link || null, image, removeImage: removeImage && !image }),
      });
      if (!bonus) setForm(initial);
      if (fileRef.current) fileRef.current.value = '';
      setRemoveImage(false);
      return bonus ? 'Saved.' : 'Bonus added.';
    });

  const remove = () => {
    if (!window.confirm('Remove this bonus for good? To take it down for a while, switch it off instead.')) return;
    void run(async () => {
      await adminJson(`/api/admin/bonuses/${bonus!.id}`, { method: 'DELETE' });
      return 'Removed.';
    });
  };

  const optional = kind === 'card' ? '' : ', optional';
  return (
    <div style={{ display: 'grid', gap: 8, maxWidth: 480, marginTop: 12 }}>
      <p style={{ margin: 0 }}>{NOTES[kind]}</p>
      {kind === 'deposit' && field('deposit', 'Which deposit (1 is the first)', { type: 'number', min: 1, max: 50 })}
      {kind !== 'card' && (
        <>
          {field('percent', 'Percent of the deposit', { inputMode: 'decimal' })}
          {field('cap', kind === 'friday' ? 'Most it can pay a week, USD' : 'Most it can pay, USD', { inputMode: 'decimal' })}
        </>
      )}
      {field('nameEn', `Title (English${optional})`, { maxLength: 80 })}
      {field('nameRu', `Title (Russian${optional})`, { maxLength: 80 })}
      {area('textEn', `Text (English${optional})`)}
      {area('textRu', `Text (Russian${optional})`)}
      {kind === 'card' && (
        <label style={LABEL}>
          Button
          <select className="dash__input" value={form.link} onChange={(e) => set('link', e.target.value)}>
            <option value="">No button</option>
            <option value="deposit">Deposit</option>
            <option value="games">Play games</option>
            <option value="vip">VIP Club</option>
            <option value="free-money">Free Money</option>
            <option value="referrals">Refer &amp; Earn</option>
          </select>
        </label>
      )}
      {bonus?.image && (
        <>
          <img
            src={`${API_URL}${bonus.image}`}
            alt="Current picture"
            width={240}
            height={150}
            style={{ objectFit: 'cover', borderRadius: 8, opacity: removeImage ? 0.3 : 1 }}
          />
          <label>
            <input type="checkbox" checked={removeImage} onChange={(e) => setRemoveImage(e.target.checked)} /> Remove this
            picture
          </label>
        </>
      )}
      <label style={LABEL}>
        {bonus?.image ? 'New picture (leave empty to keep the current one)' : 'Picture (optional)'}
        <input ref={fileRef} className="dash__input" type="file" accept="image/*" />
      </label>
      <label>
        <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} />{' '}
        {kind === 'card' ? 'Show on the site' : 'On: shown on the site and paid to players'}
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" className="dash__cta" disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : bonus ? 'Save changes' : 'Add bonus'}
        </button>
        {bonus && kind !== 'friday' && (
          <button type="button" className="dash__btn" disabled={busy} onClick={remove}>
            Remove
          </button>
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
