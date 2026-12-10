'use server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { requireRole } from '@/lib/session';
import { phoneSchema } from './phone';
type S = { error?: string; ok?: string } | undefined;
export async function savePhone(_: S, fd: FormData): Promise<S> {
  const s = await requireRole('PATIENT', 'DOCTOR', 'CLINIC_ADMIN');
  const p = phoneSchema.safeParse(String(fd.get('phone') ?? '')); if (!p.success) return { error: p.error.issues[0].message };
  await db.user.update({ where: { id: s.uid }, data: { phone: p.data } }); await audit(s.uid, 'PHONE_UPDATE', 'User', s.uid);
  revalidatePath('/paciente/datos'); return { ok: 'Teléfono guardado.' };
}
