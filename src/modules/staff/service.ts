import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { issueToken, consumeToken } from '@/modules/auth/email-tokens';

const INVITE_MS = 7 * 86_400_000;
const MAX_ACTIVE = 5;
const input = z.object({ firstName: z.string().trim().min(2, 'Ingresá el nombre').max(60), lastName: z.string().trim().min(2, 'Ingresá el apellido').max(60), email: z.string().trim().toLowerCase().email('Email inválido').max(120) });
type Doctor = { uid: string; doctorId: string };

/** Crea (o reactiva) el usuario de secretaría y devuelve un enlace de activación de un solo uso. */
export async function inviteSecretary(a: Doctor, raw: unknown): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const p = input.safeParse(raw);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  if (await db.secretary.count({ where: { doctorId: a.doctorId, revokedAt: null, user: { email: { not: d.email } } } }) >= MAX_ACTIVE) return { ok: false, error: `Podés tener hasta ${MAX_ACTIVE} usuarios de secretaría.` };
  const cur = await db.user.findUnique({ where: { email: d.email }, include: { secretary: true } });
  // Nunca se toma una cuenta ajena: sólo se reutiliza una secretaría de este mismo profesional
  if (cur && cur.secretary?.doctorId !== a.doctorId) return { ok: false, error: 'Ese email ya tiene una cuenta en HI DOC!. Usá otro.' };
  let userId = cur?.id;
  if (cur) {
    // Volver a invitar anula la clave anterior
    await db.user.update({ where: { id: cur.id }, data: { active: true, passwordHash: '!', firstName: d.firstName, lastName: d.lastName, secretary: { update: { revokedAt: null, acceptedAt: null } } } });
  } else {
    userId = (await db.user.create({ data: { ...d, passwordHash: '!', role: 'SECRETARY', secretary: { create: { doctorId: a.doctorId } } } })).id;
  }
  await audit(a.uid, 'SECRETARY_INVITE', 'User', userId);
  return { ok: true, token: await issueToken(userId!, 'INVITE', INVITE_MS) };
}

export async function revokeSecretary(a: Doctor, secretaryId: string) {
  const s = await db.secretary.findFirst({ where: { id: secretaryId, doctorId: a.doctorId, revokedAt: null } });
  if (!s) return false;
  await db.$transaction([
    db.secretary.update({ where: { id: s.id }, data: { revokedAt: new Date() } }),
    db.user.update({ where: { id: s.userId }, data: { active: false, passwordHash: '!' } }),
    db.passwordReset.updateMany({ where: { userId: s.userId, usedAt: null }, data: { usedAt: new Date() } }),
  ]);
  await audit(a.uid, 'SECRETARY_REVOKE', 'User', s.userId);
  return true;
}

export const strongPassword = (pw: string) => pw.length >= 10 && /[A-Za-z]/.test(pw) && /\d/.test(pw);

export async function activateSecretary(token: string, password: string): Promise<boolean> {
  const userId = await consumeToken(token, 'INVITE');
  if (!userId) return false;
  const s = await db.secretary.findUnique({ where: { userId } });
  if (!s || s.revokedAt) return false;
  await db.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(password, 12), failedLogins: 0, lockedUntil: null } });
  await db.secretary.update({ where: { id: s.id }, data: { acceptedAt: new Date() } });
  await audit(userId, 'SECRETARY_ACTIVATED', 'User', userId);
  return true;
}
