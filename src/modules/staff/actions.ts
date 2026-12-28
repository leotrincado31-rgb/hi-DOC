'use server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { requireRole } from '@/lib/session';
import { rateLimitDb } from '@/lib/rate-limit-db';
import { doctorStaff, findSecretary } from './access';
import { activateSecretary, inviteSecretary, revokeSecretary, strongPassword } from './service';

type State = { error?: string; ok?: string } | undefined;
const ACCEPT = 'Para continuar tenés que aceptar el compromiso de confidencialidad.';

export async function invite(_: State, fd: FormData): Promise<State> {
  const { actor } = await doctorStaff();
  if (!(await rateLimitDb(`invite:${actor.doctorId}`, 10, 60 * 60_000))) return { error: 'Demasiados intentos. Probá más tarde.' };
  const r = await inviteSecretary(actor, Object.fromEntries(fd));
  if (!r.ok) return { error: r.error };
  revalidatePath('/doctor/equipo');
  const h = await headers();
  const base = (process.env.APP_URL ?? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`).replace(/\/$/, '');
  return { ok: `Pasale este enlace (sirve una sola vez, vence en 7 días y no se vuelve a mostrar): ${base}/activar/${r.token}` };
}

export async function revoke(fd: FormData) {
  const { actor } = await doctorStaff();
  await revokeSecretary(actor, String(fd.get('id')));
  revalidatePath('/doctor/equipo');
}

export async function activate(_: State, fd: FormData): Promise<State> {
  const pw = String(fd.get('password') ?? '');
  if (fd.get('accept') !== 'on') return { error: ACCEPT };
  if (!strongPassword(pw)) return { error: 'La contraseña debe tener al menos 10 caracteres, con letras y números' };
  if (!(await activateSecretary(String(fd.get('token') ?? ''), pw))) return { error: 'El enlace es inválido o ya venció. Pedile uno nuevo al profesional.' };
  redirect('/login');
}

/** Para quien recuperó su clave sin pasar por el enlace de activación. */
export async function acceptDuty(_: State, fd: FormData): Promise<State> {
  const s = await requireRole('SECRETARY');
  const sec = await findSecretary(s.uid);
  if (!sec) redirect('/sin-acceso');
  if (fd.get('accept') !== 'on') return { error: ACCEPT };
  await db.secretary.update({ where: { id: sec.id }, data: { acceptedAt: new Date() } });
  await audit(s.uid, 'SECRETARY_ACTIVATED', 'User', s.uid);
  redirect('/secretaria');
}
