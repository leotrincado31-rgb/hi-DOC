'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { getSession, requireRole } from '@/lib/session';
import { rateLimitDb } from '@/lib/rate-limit-db';
type S = { error?: string; ok?: string } | undefined;

export async function sendFeedback(_: S, fd: FormData): Promise<S> {
  const s = await getSession(); if (!s) redirect('/login');
  if (!(await rateLimitDb(`feedback:${s.uid}`, 10, 60 * 60_000))) return { error: 'Enviaste muchos mensajes seguidos. Probá en un rato.' };
  const message = String(fd.get('message') ?? '').trim(); const kind = String(fd.get('kind') ?? 'SUGERENCIA');
  if (message.length < 5) return { error: 'Contanos un poco más (mínimo 5 caracteres).' };
  if (message.length > 2000) return { error: 'El mensaje es demasiado largo (máx. 2000 caracteres).' };
  if (!['SUGERENCIA', 'ERROR', 'OTRO'].includes(kind)) return { error: 'Tipo inválido' };
  const page = String(fd.get('page') ?? '').slice(0, 200).replace(/[^\w\-/?=&%.]/g, '');
  const f = await db.feedback.create({ data: { userId: s.uid, role: s.role, page, kind, message } });
  await audit(s.uid, 'FEEDBACK_SENT', 'Feedback', f.id);
  return { ok: '¡Gracias! Recibimos tu mensaje.' };
}
export async function markFeedbackRead(fd: FormData) {
  await requireRole('ADMIN', 'SUPPORT');
  await db.feedback.update({ where: { id: String(fd.get('id')) }, data: { status: 'READ' } }); revalidatePath('/admin/sugerencias');
}
