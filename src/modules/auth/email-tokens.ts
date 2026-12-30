import { randomBytes } from 'node:crypto';
import { db } from '@/lib/db';
import { sha256 } from '@/lib/crypto';
import { queueEmail } from '@/lib/mail';
const base = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/** Crea un token de un solo uso (se guarda sólo su hash). Invalida los anteriores del mismo tipo. */
export async function issueToken(userId: string, kind: 'VERIFY_EMAIL' | 'RESET' | 'INVITE', ttlMs: number) {
  const token = randomBytes(32).toString('base64url');
  await db.passwordReset.updateMany({ where: { userId, kind, usedAt: null }, data: { usedAt: new Date() } });
  await db.passwordReset.create({ data: { userId, kind, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) } });
  return token;
}
export async function consumeToken(token: string, kind: 'VERIFY_EMAIL' | 'RESET' | 'INVITE') {
  const t = await db.passwordReset.findUnique({ where: { tokenHash: sha256(token) } });
  if (!t || t.kind !== kind || t.usedAt || t.expiresAt < new Date()) return null;
  const r = await db.passwordReset.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } }); // atómico: un solo uso
  return r.count === 1 ? t.userId : null;
}
export async function sendVerificationEmail(userId: string, email: string, firstName: string) {
  const token = await issueToken(userId, 'VERIFY_EMAIL', 48 * 3_600_000);
  return queueEmail('VERIFY_EMAIL', token.slice(0, 16), email, 'Confirmá tu email en HI DOC!', `Hola ${firstName}, confirmá tu email ingresando acá (vence en 48 h):\n${base()}/verificar-email/${token}\n\nSi no creaste la cuenta, ignorá este mensaje.`);
}
export async function sendResetEmail(userId: string, email: string) {
  const token = await issueToken(userId, 'RESET', 3_600_000);
  await queueEmail('RESET', token.slice(0, 16), email, 'Restablecé tu contraseña de HI DOC!', `Para elegir una nueva contraseña ingresá acá (vence en 1 hora):\n${base()}/recuperar/${token}\n\nSi no lo pediste, ignorá este mensaje: tu contraseña no cambia.`);
}
