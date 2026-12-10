import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Role } from '@prisma/client';

export type SessionUser = { uid: string; role: Role; name: string };
const COOKIE = 'hidoc_session';
const MAX_AGE = 60 * 60 * 8; // 8 h; sesión corta por tratarse de datos de salud

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error('AUTH_SECRET faltante o demasiado corto (mín. 32 caracteres)');
  return new TextEncoder().encode(s);
};

export async function createSession(u: SessionUser) {
  const token = await new SignJWT({ ...u }).setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: MAX_AGE });
}
export async function destroySession() { (await cookies()).delete(COOKIE); }

export async function getSession(): Promise<SessionUser | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, secret());
    return { uid: payload.uid as string, role: payload.role as Role, name: payload.name as string };
  } catch { return null; }
}
/** Exige sesión y rol; redirige si no corresponde. */
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const s = await getSession();
  if (!s) redirect('/login');
  if (!roles.includes(s.role)) redirect('/');
  return s;
}

// Sesión "pendiente de 2.º factor": cookie firmada de 5 min que SÓLO sirve en /login/2fa (no da acceso a nada).
const PENDING = 'hidoc_2fa';
export async function createPending(uid: string) {
  const t = await new SignJWT({ uid, purpose: '2fa' }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('300s').sign(secret());
  (await cookies()).set(PENDING, t, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/login', maxAge: 300 });
}
export async function readPending(): Promise<string | null> {
  const t = (await cookies()).get(PENDING)?.value; if (!t) return null;
  try { const { payload } = await jwtVerify(t, secret()); return payload.purpose === '2fa' ? (payload.uid as string) : null; } catch { return null; }
}
export async function clearPending() { (await cookies()).delete(PENDING); }
