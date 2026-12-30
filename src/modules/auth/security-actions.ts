'use server';
import { emailConfigured } from '@/lib/mail';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { encryptField, decryptField, sha256 } from '@/lib/crypto';
import { createSession, getSession, readPending, clearPending, destroySession } from '@/lib/session';
import { rateLimitDb } from '@/lib/rate-limit-db';
import * as totp from '@/lib/totp';
import { consumeToken, sendResetEmail, sendVerificationEmail } from './email-tokens';

type S = { error?: string; ok?: string } | undefined;
const ip = async () => (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
const home = (r: string) => (r === 'DOCTOR' || r === 'CLINIC_ADMIN' ? '/doctor' : r === 'PATIENT' ? '/paciente' : r === 'SECRETARY' ? '/secretaria' : '/admin');
const newRecovery = () => Array.from({ length: 8 }, () => randomBytes(5).toString('hex').match(/.{5}/g)!.join('-'));

/** Segundo paso del login. Acepta código TOTP o un código de recuperación (un solo uso). */
export async function verifyLogin2fa(_: S, fd: FormData): Promise<S> {
  const uid = await readPending(); if (!uid) redirect('/login');
  if (!(await rateLimitDb(`2fa:${uid}`, 6, 10 * 60_000))) return { error: 'Demasiados intentos. Esperá unos minutos.' };
  const u = await db.user.findUniqueOrThrow({ where: { id: uid } });
  const input = String(fd.get('code') ?? '').trim();
  let ok = false;
  if (u.totpSecretEnc && /^\d{6}$/.test(input.replace(/\s/g, ''))) {
    const step = totp.verify(decryptField(u.totpSecretEnc), input, u.totpLastStep);
    if (step !== null) { ok = true; await db.user.update({ where: { id: uid }, data: { totpLastStep: step } }); }
  } else if (u.recoveryHashes && input) {
    const hashes: string[] = JSON.parse(u.recoveryHashes); const h = sha256(input.toLowerCase());
    if (hashes.includes(h)) { ok = true; await db.user.update({ where: { id: uid }, data: { recoveryHashes: JSON.stringify(hashes.filter((x) => x !== h)) } }); await audit(uid, 'RECOVERY_CODE_USED', 'User', uid); }
  }
  if (!ok) { await audit(uid, 'LOGIN_2FA_FAILED', 'User', uid); return { error: 'Código incorrecto' }; }
  await clearPending(); await audit(uid, 'LOGIN', 'User', uid, { twoFactor: true });
  await createSession({ uid, role: u.role, name: `${u.firstName} ${u.lastName}` });
  redirect(home(u.role));
}

export async function startTotpSetup() {
  const s = await getSession(); if (!s) redirect('/login');
  const u = await db.user.findUniqueOrThrow({ where: { id: s.uid } });
  if (u.totpEnabled) return;
  await db.user.update({ where: { id: s.uid }, data: { totpSecretEnc: encryptField(totp.newSecret()) } });
  revalidatePath('/cuenta/seguridad');
}
/** Confirma el alta con un código válido y devuelve los códigos de recuperación (se muestran UNA vez). */
export async function confirmTotp(_: S, fd: FormData): Promise<S> {
  const s = await getSession(); if (!s) redirect('/login');
  if (!(await rateLimitDb(`2fasetup:${s.uid}`, 8, 10 * 60_000))) return { error: 'Demasiados intentos.' };
  const u = await db.user.findUniqueOrThrow({ where: { id: s.uid } });
  if (!u.totpSecretEnc || u.totpEnabled) return { error: 'Iniciá la configuración de nuevo.' };
  const step = totp.verify(decryptField(u.totpSecretEnc), String(fd.get('code') ?? ''));
  if (step === null) return { error: 'Código incorrecto. Revisá la hora de tu teléfono.' };
  const codes = newRecovery();
  await db.user.update({ where: { id: s.uid }, data: { totpEnabled: true, totpLastStep: step, recoveryHashes: JSON.stringify(codes.map((c) => sha256(c))) } });
  await audit(s.uid, '2FA_ENABLED', 'User', s.uid); // sin revalidatePath: la página debe seguir mostrando los códigos (una sola vez)
  return { ok: `Verificación en dos pasos activada. Guardá estos códigos de recuperación (se muestran una sola vez): ${codes.join('  ')}` };
}
export async function disableTotp(_: S, fd: FormData): Promise<S> {
  const s = await getSession(); if (!s) redirect('/login');
  if (!(await rateLimitDb(`2fadis:${s.uid}`, 6, 10 * 60_000))) return { error: 'Demasiados intentos.' };
  const u = await db.user.findUniqueOrThrow({ where: { id: s.uid } });
  if (u.role === 'ADMIN' || u.role === 'SUPPORT') return { error: 'El personal de administración no puede desactivar la verificación en dos pasos.' };
  if (!(await bcrypt.compare(String(fd.get('password') ?? ''), u.passwordHash))) return { error: 'Contraseña incorrecta' };
  const step = u.totpSecretEnc ? totp.verify(decryptField(u.totpSecretEnc), String(fd.get('code') ?? ''), u.totpLastStep) : null;
  if (step === null) return { error: 'Código incorrecto' };
  await db.user.update({ where: { id: s.uid }, data: { totpEnabled: false, totpSecretEnc: null, totpLastStep: null, recoveryHashes: null } });
  await audit(s.uid, '2FA_DISABLED', 'User', s.uid); revalidatePath('/cuenta/seguridad'); return { ok: 'Verificación en dos pasos desactivada.' };
}

export async function resendVerification(_: S, _fd: FormData): Promise<S> {
  const s = await getSession(); if (!s) redirect('/login');
  if (!emailConfigured()) return { error: 'El envío de emails todavía no está activado en este sitio. Pedile a la administración que confirme tu cuenta.' };
  if (!(await rateLimitDb(`verify:${s.uid}`, 3, 60 * 60_000))) return { error: 'Ya pediste varios enlaces. Probá de nuevo en una hora.' };
  const u = await db.user.findUniqueOrThrow({ where: { id: s.uid } });
  if (u.emailVerified) return { ok: 'Tu email ya está confirmado.' };
  const sent = await sendVerificationEmail(u.id, u.email, u.firstName);
  return sent.status === 'SENT' ? { ok: `Te enviamos el enlace a ${u.email}. Si no lo ves, revisá el correo no deseado.` } : { error: 'No pudimos enviar el email. Probá más tarde.' };
}

/** Recuperación: responde siempre igual exista o no la cuenta (no revela qué emails están registrados). */
export async function requestReset(_: S, fd: FormData): Promise<S> {
  const email = String(fd.get('email') ?? '').toLowerCase().trim();
  if (!(await rateLimitDb(`reset:${await ip()}`, 5, 60 * 60_000)) || !(await rateLimitDb(`reset:${email}`, 3, 60 * 60_000))) return { error: 'Demasiados intentos. Probá más tarde.' };
  const u = await db.user.findUnique({ where: { email } });
  if (u?.active) { await sendResetEmail(u.id, u.email); await audit(u.id, 'PASSWORD_RESET_REQUEST', 'User', u.id); }
  return { ok: 'Si el email está registrado, te enviamos un enlace para restablecer la contraseña.' };
}
export async function resetPassword(_: S, fd: FormData): Promise<S> {
  const pw = String(fd.get('password') ?? '');
  if (pw.length < 10 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return { error: 'La contraseña debe tener al menos 10 caracteres, con letras y números' };
  const uid = await consumeToken(String(fd.get('token') ?? ''), 'RESET');
  if (!uid) return { error: 'El enlace es inválido o ya venció. Pedí uno nuevo.' };
  // También confirma el email (llegó el enlace) y desbloquea la cuenta; el 2.º factor NO se omite.
  await db.user.update({ where: { id: uid }, data: { passwordHash: await bcrypt.hash(pw, 12), emailVerified: true, failedLogins: 0, lockedUntil: null } });
  await audit(uid, 'PASSWORD_RESET_DONE', 'User', uid); await destroySession();
  redirect('/login?reset=1');
}
