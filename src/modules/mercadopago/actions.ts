'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { rateLimit } from '@/lib/rate-limit';
import { currentStaff, doctorStaff } from '@/modules/staff/access';
import { connectAccount, disconnectAccount, paymentLink, syncAppointment } from './service';

type State = { error?: string; ok?: string } | undefined;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '');
const WAIT = { error: 'Demasiados intentos seguidos. Esperá un minuto.' };

export async function connectMp(_: State, fd: FormData): Promise<State> {
  const { actor } = await doctorStaff();
  if (!rateLimit(`mp-connect:${actor.uid}`, 5, 60_000)) return WAIT;
  const r = await connectAccount(actor.uid, actor.doctorId, str(fd, 'token'));
  if (!r.ok) return { error: r.error };
  revalidatePath('/doctor/mercadopago');
  return { ok: 'Cuenta conectada.' };
}
export async function disconnectMp() {
  const { actor } = await doctorStaff();
  await disconnectAccount(actor.uid, actor.doctorId);
  revalidatePath('/doctor/mercadopago');
}
export async function createLink(_: State, fd: FormData): Promise<State> {
  const { actor, base } = await currentStaff();
  if (!rateLimit(`mp-link:${actor.uid}`, 20, 60_000)) return WAIT;
  const r = await paymentLink(actor.uid, { id: str(fd, 'id'), doctorId: actor.doctorId });
  if (!r.ok) return { error: r.error };
  revalidatePath(`${base}/agenda`, 'layout');
  return { ok: 'Link creado.' };
}
export async function checkPayments(_: State, fd: FormData): Promise<State> {
  const { actor, base } = await currentStaff();
  if (!rateLimit(`mp-check:${actor.uid}`, 10, 60_000)) return WAIT;
  const r = await syncAppointment(actor.doctorId, str(fd, 'id'));
  if (!r.ok) return { error: r.error };
  revalidatePath(`${base}/agenda`, 'layout');
  return { ok: 'Verificado con Mercado Pago.' };
}
export async function payAppointment(_: State, fd: FormData): Promise<State> {
  const s = await requireRole('PATIENT');
  if (!rateLimit(`mp-pay:${s.uid}`, 10, 60_000)) return WAIT;
  const patient = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  const r = await paymentLink(s.uid, { id: str(fd, 'id'), patientId: patient.id });
  if (!r.ok) return { error: r.error };
  redirect(r.url);
}
