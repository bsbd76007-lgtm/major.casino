import { readFileSync } from 'fs';
import { resolve } from 'path';

import type { MailAttachment } from './mailer.service';

export type CodeEmailKind = 'register' | 'login' | 'reset';
export type EmailLocale = 'en' | 'ru';

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
  attachments: MailAttachment[];
}

interface CodeEmailCopy {
  subject: (code: string) => string;
  eyebrow: string;
  title: string;
  intro: string;
  notice: string;
  reason: string;
}

interface LocaleChrome {
  yourCode: string;
  duration: (minutes: number) => string;
  expiresLead: string;
  singleUse: string;
  textValidity: (duration: string) => string;
  preheader: (code: string, duration: string) => string;
  sentTo: (to: string, reason: string) => string;
  footer: (year: number) => string;
}

const COPY: Record<EmailLocale, Record<CodeEmailKind, CodeEmailCopy>> = {
  en: {
    register: {
      subject: (code) => `${code} is your Major Casino verification code`,
      eyebrow: 'Account verification',
      title: 'Confirm your email',
      intro: 'Welcome to Major Casino. Enter this code to finish creating your account.',
      notice:
        'If you did not sign up, you can safely ignore this email. No account is created until the code is entered.',
      reason: 'someone started creating a Major Casino account with this address',
    },
    login: {
      subject: (code) => `${code} is your Major Casino sign-in code`,
      eyebrow: 'Sign-in verification',
      title: 'Your sign-in code',
      intro: 'Use this code to finish signing in to your Major Casino account.',
      notice:
        'If this was not you, someone may know your password. Change it right away and never share this code. Major Casino staff will never ask you for it.',
      reason: 'a sign-in to your Major Casino account was requested',
    },
    reset: {
      subject: (code) => `${code} is your Major Casino password reset code`,
      eyebrow: 'Password reset',
      title: 'Reset your password',
      intro: 'Use this code to set a new password for your Major Casino account.',
      notice:
        'If you did not ask to reset your password, ignore this email. Your password stays the same and cannot be changed without this code.',
      reason: 'a password reset was requested for your Major Casino account',
    },
  },
  ru: {
    register: {
      subject: (code) => `${code} — код подтверждения Major Casino`,
      eyebrow: 'Подтверждение аккаунта',
      title: 'Подтвердите email',
      intro: 'Добро пожаловать в Major Casino. Введите этот код, чтобы завершить регистрацию.',
      notice:
        'Если вы не регистрировались, просто проигнорируйте это письмо. Аккаунт не будет создан, пока не введён код.',
      reason: 'с этим адресом начали создавать аккаунт Major Casino',
    },
    login: {
      subject: (code) => `${code} — код для входа в Major Casino`,
      eyebrow: 'Подтверждение входа',
      title: 'Ваш код для входа',
      intro: 'Введите этот код, чтобы завершить вход в аккаунт Major Casino.',
      notice:
        'Если это были не вы, возможно, кто-то знает ваш пароль. Сразу смените его и никому не сообщайте этот код. Сотрудники Major Casino никогда его не запрашивают.',
      reason: 'был запрошен вход в ваш аккаунт Major Casino',
    },
    reset: {
      subject: (code) => `${code} — код сброса пароля Major Casino`,
      eyebrow: 'Сброс пароля',
      title: 'Сброс пароля',
      intro: 'Введите этот код, чтобы задать новый пароль для аккаунта Major Casino.',
      notice:
        'Если вы не запрашивали сброс пароля, проигнорируйте это письмо. Пароль останется прежним, и без этого кода его нельзя изменить.',
      reason: 'был запрошен сброс пароля для вашего аккаунта Major Casino',
    },
  },
};

function russianMinutes(minutes: number): string {
  const mod10 = minutes % 10;
  const mod100 = minutes % 100;
  if (mod10 === 1 && mod100 !== 11) return `${minutes} минуту`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${minutes} минуты`;
  return `${minutes} минут`;
}

const CHROME: Record<EmailLocale, LocaleChrome> = {
  en: {
    yourCode: 'Your code',
    duration: (m) => `${m} minute${m === 1 ? '' : 's'}`,
    expiresLead: 'Expires in',
    singleUse: 'can be used once',
    textValidity: (d) => `Expires in ${d} and can be used once.`,
    preheader: (code, d) => `Your code is ${code}. It expires in ${d}.`,
    sentTo: (to, reason) => `This email was sent to ${to} because ${reason}.`,
    footer: (year) => `© ${year} Major Casino · 18+ · Please play responsibly.`,
  },
  ru: {
    yourCode: 'Ваш код',
    duration: russianMinutes,
    expiresLead: 'Действует',
    singleUse: 'одноразовый',
    textValidity: (d) => `Код действует ${d}, использовать его можно один раз.`,
    preheader: (code, d) => `Ваш код: ${code}. Действует ${d}.`,
    sentTo: (to, reason) => `Это письмо отправлено на ${to}, потому что ${reason}.`,
    footer: (year) => `© ${year} Major Casino · 18+ · Играйте ответственно.`,
  },
};

export function parseEmailLocale(value: unknown): EmailLocale {
  return value === 'ru' ? 'ru' : 'en';
}

const LOGO_CID = 'major-logo';
const LOGO_PATH = resolve(__dirname, '../../assets/email/major-mark.png');

let logo: Buffer | null | undefined;

function loadLogo(): Buffer | null {
  if (logo !== undefined) return logo;
  try {
    logo = readFileSync(LOGO_PATH);
  } catch {
    logo = null;
  }
  return logo;
}

const C = {
  page: '#f4f6f9',
  card: '#ffffff',
  header: '#0a0a0c',
  mark: '#1f57d6',
  onMark: '#ffffff',
  text: '#10161d',
  muted: '#55616f',
  line: '#d8dee7',
  accentText: '#1d4ed8',
  codeBg: '#f4f6f9',
};

const SANS =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const MONO = "'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, 'Courier New', monospace";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function brandMark(hasLogo: boolean): string {
  if (hasLogo) {
    return `<td width="32" valign="middle" style="width:32px;"><img src="cid:${LOGO_CID}" width="32" height="29" alt="Major Casino" style="display:block;width:32px;height:29px;border:0;outline:none;text-decoration:none;"></td>`;
  }
  return `<td width="32" height="32" align="center" valign="middle" style="width:32px;height:32px;background-color:${C.mark};border-radius:8px;font-family:${SANS};font-size:18px;font-weight:800;line-height:32px;color:${C.onMark};">M</td>`;
}

export function renderCodeEmail(
  kind: CodeEmailKind,
  params: { code: string; to: string; ttlMinutes: number; locale?: EmailLocale }
): RenderedMail {
  const locale = params.locale ?? 'en';
  const copy = COPY[locale][kind];
  const chrome = CHROME[locale];
  const { code, to, ttlMinutes } = params;
  const duration = chrome.duration(ttlMinutes);
  const year = new Date().getUTCFullYear();
  const subject = copy.subject(code);
  const logoBytes = loadLogo();

  const text = [
    copy.title,
    '',
    copy.intro,
    '',
    `${chrome.yourCode}: ${code}`,
    chrome.textValidity(duration),
    '',
    copy.notice,
    '',
    '—',
    chrome.sentTo(to, copy.reason),
    chrome.footer(year),
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${C.page};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(chrome.preheader(code, duration))}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${C.page};">
<tr>
<td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
<tr>
<td style="background-color:${C.header};border-radius:12px 12px 0 0;padding:24px 32px;">
<table role="presentation" cellspacing="0" cellpadding="0" border="0">
<tr>
${brandMark(logoBytes !== null)}
<td style="padding-left:12px;font-family:${SANS};font-size:18px;font-weight:800;color:#ffffff;">Major</td>
</tr>
</table>
</td>
</tr>
<tr>
<td style="background-color:${C.card};border-left:1px solid ${C.line};border-right:1px solid ${C.line};padding:32px 32px 8px 32px;font-family:${SANS};">
<p style="margin:0 0 8px 0;font-size:12px;font-weight:700;color:${C.accentText};">${escapeHtml(copy.eyebrow)}</p>
<h1 style="margin:0 0 16px 0;font-size:24px;line-height:32px;font-weight:700;color:${C.text};">${escapeHtml(copy.title)}</h1>
<p style="margin:0 0 24px 0;font-size:16px;line-height:24px;color:${C.text};">${escapeHtml(copy.intro)}</p>
</td>
</tr>
<tr>
<td style="background-color:${C.card};border-left:1px solid ${C.line};border-right:1px solid ${C.line};padding:0 32px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
<tr>
<td align="center" style="background-color:${C.codeBg};border:1px solid ${C.line};border-radius:12px;padding:24px 16px;">
<p style="margin:0 0 8px 0;font-family:${SANS};font-size:12px;font-weight:600;color:${C.muted};">${escapeHtml(chrome.yourCode)}</p>
<p style="margin:0;font-family:${MONO};font-size:36px;line-height:44px;font-weight:700;letter-spacing:10px;padding-left:10px;color:${C.text};">${escapeHtml(code)}</p>
</td>
</tr>
</table>
</td>
</tr>
<tr>
<td style="background-color:${C.card};border-left:1px solid ${C.line};border-right:1px solid ${C.line};padding:16px 32px 32px 32px;font-family:${SANS};">
<p style="margin:0 0 24px 0;font-size:14px;line-height:20px;color:${C.muted};text-align:center;">${escapeHtml(chrome.expiresLead)} <strong style="color:${C.text};">${escapeHtml(duration)}</strong> &middot; ${escapeHtml(chrome.singleUse)}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
<tr><td style="border-top:1px solid ${C.line};font-size:0;line-height:0;height:1px;">&nbsp;</td></tr>
</table>
<p style="margin:24px 0 0 0;font-size:14px;line-height:20px;color:${C.muted};">${escapeHtml(copy.notice)}</p>
</td>
</tr>
<tr>
<td style="background-color:${C.card};border:1px solid ${C.line};border-top:0;border-radius:0 0 12px 12px;font-size:0;line-height:0;height:8px;">&nbsp;</td>
</tr>
<tr>
<td align="center" style="padding:24px 16px 0 16px;font-family:${SANS};font-size:12px;line-height:20px;color:${C.muted};">
${escapeHtml(chrome.sentTo(to, copy.reason))}<br>
${escapeHtml(chrome.footer(year))}
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;

  const attachments: MailAttachment[] = logoBytes
    ? [{ filename: 'major.png', content: logoBytes, cid: LOGO_CID, contentType: 'image/png' }]
    : [];

  return { subject, text, html, attachments };
}

const ACCOUNT_EXISTS: Record<EmailLocale, { subject: string; lines: (to: string) => string[] }> = {
  en: {
    subject: 'You already have a Major Casino account',
    lines: (to) => [
      `Someone tried to create a new Major Casino account with ${to}, but this address already has one.`,
      'If it was you, sign in instead. If you forgot your password, use "Forgot password" on the sign-in page.',
      'If it was not you, you can ignore this email. Nothing about your account has changed.',
    ],
  },
  ru: {
    subject: 'У вас уже есть аккаунт Major Casino',
    lines: (to) => [
      `Кто-то пытался создать новый аккаунт Major Casino с адресом ${to}, но аккаунт с этим адресом уже существует.`,
      'Если это были вы, просто войдите. Если вы забыли пароль, воспользуйтесь ссылкой «Забыли пароль» на странице входа.',
      'Если это были не вы, проигнорируйте это письмо. С вашим аккаунтом ничего не произошло.',
    ],
  },
};

/**
 * Sent instead of a sign-up code when the address is already registered, so
 * the sign-up endpoint can answer the same way for new and existing emails.
 */
export function renderAccountExistsEmail(params: { to: string; locale?: EmailLocale }): RenderedMail {
  const copy = ACCOUNT_EXISTS[params.locale ?? 'en'];
  const lines = copy.lines(params.to);
  const paragraphs = lines
    .map((line) => `<p style="margin:0 0 16px 0;font-size:16px;line-height:24px;color:${C.text};">${escapeHtml(line)}</p>`)
    .join('\n');
  const html = `<!DOCTYPE html>
<html lang="${params.locale ?? 'en'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(copy.subject)}</title></head>
<body style="margin:0;padding:32px 16px;background-color:${C.page};font-family:${SANS};">
<div style="max-width:560px;margin:0 auto;background-color:${C.card};border:1px solid ${C.line};border-radius:12px;padding:32px;">
<h1 style="margin:0 0 16px 0;font-size:22px;line-height:30px;font-weight:700;color:${C.text};">${escapeHtml(copy.subject)}</h1>
${paragraphs}
</div>
</body>
</html>`;
  return { subject: copy.subject, text: lines.join('\n\n'), html, attachments: [] };
}
