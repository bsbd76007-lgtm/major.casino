import { telegramApi, type ButtonIcon } from '../src/services/telegram.service';

const WANTED: Record<ButtonIcon, string[]> = {
  balance: ['💰', '💵', '💳', '🪙'],
  bets: ['🎲', '🎰', '🃏', '🎯'],
  security: ['🛡', '🛡️', '🔐'],
  site: ['🌐', '🔗', '🏠'],
  refresh: ['🔄', '🔃', '♻️'],
  back: ['⬅️', '◀️', '🔙', '↩️'],
  lock: ['🔒', '🚫', '⛔️', '⛔'],
  unlink: ['🔌', '✂️', '❌'],
  confirm: ['✅', '✔️', '☑️'],
  cancel: ['✖️', '❌', '🚫'],
};

interface Sticker {
  emoji?: string;
  custom_emoji_id?: string;
}

async function main() {
  const raw = process.argv[2]?.trim();
  if (!raw) throw new Error('Pass a custom emoji pack: its name or its t.me/addemoji/<name> link.');
  const name = raw.replace(/^https?:\/\/t\.me\/addemoji\//, '').replace(/\/$/, '');

  const set = await telegramApi<{ title: string; sticker_type: string; stickers: Sticker[] }>('getStickerSet', { name });
  if (!set) throw new Error(`Telegram did not return a pack called "${name}". Check TELEGRAM_BOT_TOKEN and the name.`);
  if (set.sticker_type !== 'custom_emoji') throw new Error(`"${set.title}" is a sticker pack, not a custom emoji pack.`);

  console.log(`${set.title} — ${set.stickers.length} emoji\n`);
  for (const sticker of set.stickers) console.log(`  ${sticker.emoji ?? '?'}  ${sticker.custom_emoji_id ?? ''}`);

  const picked: Partial<Record<ButtonIcon, string>> = {};
  for (const [icon, candidates] of Object.entries(WANTED) as Array<[ButtonIcon, string[]]>) {
    const match = set.stickers.find((s) => s.emoji && s.custom_emoji_id && candidates.includes(s.emoji));
    if (match?.custom_emoji_id) picked[icon] = match.custom_emoji_id;
  }

  const missing = (Object.keys(WANTED) as ButtonIcon[]).filter((icon) => !picked[icon]);
  console.log(`\nAdd to apps/server/.env:\n\nTELEGRAM_BUTTON_ICONS='${JSON.stringify(picked)}'\n`);
  if (missing.length) console.log(`No match in this pack for: ${missing.join(', ')} — fill those in by hand from the list above.`);
}

main().catch((e) => {
  console.error('Failed:', e instanceof Error ? e.message : e);
  process.exit(1);
});
