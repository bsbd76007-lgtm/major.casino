'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import type { Tournament } from '@/hooks/useTournaments';
import { adminFetch } from '@/lib/adminClient';

export type AdminTournament = Tournament;

const LABEL = { display: 'grid', gap: 4 } as const;
const PICTURE = { width: 1280, height: 800 };

const toInput = (iso: string | null | undefined) => iso?.slice(0, 16) ?? '';
const toIso = (value: string) => (value ? `${value.slice(0, 16)}:00.000Z` : null);

// Crops the chosen photo to the card's 16:10 and returns it as a base64 JPEG,
// so a phone photo never has to be resized by hand.
async function preparePicture(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = PICTURE.width;
  canvas.height = PICTURE.height;
  const scale = Math.max(PICTURE.width / bitmap.width, PICTURE.height / bitmap.height);
  const width = bitmap.width * scale;
  const height = bitmap.height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PICTURE.width, PICTURE.height);
  ctx.drawImage(bitmap, (PICTURE.width - width) / 2, (PICTURE.height - height) / 2, width, height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82).split(',')[1];
}

// Adds a tournament, or edits the one passed in. The Urus and Mega draws have
// fixed rules, so only their dates and visibility can change.
export function TournamentForm({ tournament }: { tournament?: AdminTournament }) {
  const router = useRouter();
  const isDraw = tournament?.kind === 'draw';
  const initial = {
    nameEn: tournament?.name.en ?? '',
    nameRu: tournament?.name.ru ?? '',
    prizeEn: tournament?.prize.en ?? '',
    prizeRu: tournament?.prize.ru ?? '',
    ledeEn: tournament?.lede.en ?? '',
    ledeRu: tournament?.lede.ru ?? '',
    winners: String(tournament?.winners ?? 1),
    minWager: tournament?.minWager ?? '',
    period: tournament?.period ?? '',
    startsAt: toInput(tournament?.startsAt),
    endsAt: toInput(tournament?.endsAt),
    active: tournament?.active ?? true,
  };
  const [form, setForm] = useState(initial);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const set = (key: keyof typeof form, value: string | boolean) => setForm((prev) => ({ ...prev, [key]: value }));
  const field = (key: Exclude<keyof typeof form, 'active'>, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label style={LABEL}>
      {label}
      <input className="dash__input" value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </label>
  );

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const file = fileRef.current?.files?.[0];
      let image: string | undefined;
      if (file) {
        try {
          image = await preparePicture(file);
        } catch {
          setMessage('That picture could not be read. Try a JPG or PNG.');
          return;
        }
      }
      const response = await adminFetch(
        tournament ? `/api/admin/tournaments/${tournament.id}` : '/api/admin/tournaments',
        {
          method: tournament ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...form,
            period: form.period || null,
            startsAt: toIso(form.startsAt),
            endsAt: toIso(form.endsAt),
            image,
          }),
        }
      );
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
        setMessage(String(body.detail ?? body.message ?? body.error ?? 'Could not save'));
        return;
      }
      if (!tournament) setForm(initial);
      if (fileRef.current) fileRef.current.value = '';
      setMessage(tournament ? 'Saved.' : 'Tournament added.');
      router.refresh();
    } catch {
      setMessage('Could not reach the admin API.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 8, maxWidth: 480, marginTop: 12 }}>
      {!isDraw && (
        <>
          {field('nameEn', 'Name (English)', { maxLength: 80 })}
          {field('nameRu', 'Name (Russian)', { maxLength: 80 })}
          {field('prizeEn', 'Prize (English)', { maxLength: 80 })}
          {field('prizeRu', 'Prize (Russian)', { maxLength: 80 })}
          {field('ledeEn', 'Description (English, optional)', { maxLength: 300 })}
          {field('ledeRu', 'Description (Russian, optional)', { maxLength: 300 })}
          {field('winners', 'Number of winners', { type: 'number', min: 1, max: 100 })}
          {field('minWager', 'Minimum wager to win, USD', { inputMode: 'decimal' })}
          <label style={LABEL}>
            Schedule
            <select className="dash__input" value={form.period} onChange={(e) => set('period', e.target.value)}>
              <option value="">Fixed dates</option>
              <option value="month">Repeats every calendar month</option>
              <option value="quarter">Repeats every calendar quarter</option>
            </select>
          </label>
        </>
      )}
      {!form.period && (
        <>
          {field('startsAt', 'Starts (UTC)', { type: 'datetime-local' })}
          {field('endsAt', isDraw ? 'Draw time (UTC)' : 'Ends (UTC)', { type: 'datetime-local' })}
          <p style={{ margin: 0 }}>Only bets placed between these dates count, so moving the start can change standings or tickets.</p>
        </>
      )}
      {!isDraw && (
        <label style={LABEL}>
          Picture{tournament ? ' (leave empty to keep the current one)' : ''}
          <input ref={fileRef} className="dash__input" type="file" accept="image/*" />
        </label>
      )}
      <label>
        <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} /> Show on the site
      </label>
      <button type="button" className="dash__cta" disabled={busy} onClick={() => void save()}>
        {busy ? 'Saving…' : tournament ? 'Save changes' : 'Add tournament'}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
