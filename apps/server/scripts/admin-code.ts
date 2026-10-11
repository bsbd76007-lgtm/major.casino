import { prisma } from '../src/config/prisma';
import {
  base32Decode,
  currentStep,
  generateBackupCodes,
  generateSecret,
  hotp,
  openSecret,
  otpauthUri,
  sealSecret,
  TOTP,
} from '../src/services/totp.service';

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? 'admin@frigat.local').trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true, totpEnabled: true, totpSecret: true },
  });
  if (!user) throw new Error(`No account for ${email}.`);
  if (user.role !== 'ADMIN') throw new Error(`${email} is not an admin.`);

  if (process.argv.includes('--reset')) {
    await prisma.user.update({
      where: { id: user.id },
      data: { totpEnabled: false, totpSecret: null, totpLastStep: null, totpBackupCodes: [] },
    });
    console.log(`Two-factor sign-in cleared for ${email}. Sign in with the password, then set it up again under Account → Security.`);
    return;
  }

  let secret = user.totpEnabled && user.totpSecret ? openSecret(user.totpSecret) : null;

  if (!secret) {
    secret = generateSecret();
    const { codes, hashes } = generateBackupCodes();
    await prisma.user.update({
      where: { id: user.id },
      data: { totpSecret: sealSecret(secret), totpEnabled: true, totpLastStep: null, totpBackupCodes: hashes },
    });
    console.log(`Authenticator enrolled for ${email}.\n`);
    console.log(`Secret (add to any authenticator app): ${secret}`);
    console.log(`otpauth URI: ${otpauthUri(secret, email)}\n`);
    console.log('Backup codes (each works once):');
    for (const code of codes) console.log(`  ${code}`);
    console.log('');
  }

  const step = currentStep();
  const secondsLeft = TOTP.stepSeconds - (Math.floor(Date.now() / 1000) % TOTP.stepSeconds);
  console.log(`Current code: ${hotp(base32Decode(secret), step)}  (valid ~${secondsLeft}s, next: ${hotp(base32Decode(secret), step + 1)})`);
}

main()
  .catch((e) => {
    console.error('Failed:', e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
