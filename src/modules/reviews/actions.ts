'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { audit } from '@/lib/audit';
import { findPII } from './pii';
import type { ActionState } from '@/modules/agenda/actions';

const score = z.coerce.number().int().min(1).max(5);
const schema = z.object({ appointmentId: z.string(), qualityOfCare: score, waitTime: score, punctuality: score, treatment: score, facilities: score, timeDedicated: score, feeTransparency: score,
  extraCharged: z.string().optional(), extraWasInformed: z.enum(['yes', 'no']).optional(), comment: z.string().trim().max(600).optional() });

export async function submitReview(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole('PATIENT');
  const p = schema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: 'Completá todas las calificaciones (1 a 5).' };
  const d = p.data;
  const a = await db.appointment.findUnique({ where: { id: d.appointmentId }, include: { patient: true, review: true } });
  // Verificación de consulta real: turno propio, completado, una sola opinión
  if (!a || a.patient.userId !== s.uid || a.status !== 'COMPLETED') return { error: 'Sólo podés opinar sobre consultas realizadas.' };
  if (a.review) return { error: 'Ya opinaste sobre esta consulta.' };
  if (d.comment) { const pii = findPII(d.comment); if (pii) return { error: `Por privacidad, el comentario no puede incluir ${pii}.` }; }
  const extra = d.extraCharged === 'on';
  await db.review.create({ data: {
    appointmentId: a.id, doctorId: a.doctorId, patientId: a.patientId, qualityOfCare: d.qualityOfCare, waitTime: d.waitTime, punctuality: d.punctuality, treatment: d.treatment,
    facilities: d.facilities, timeDedicated: d.timeDedicated, feeTransparency: d.feeTransparency, extraCharged: extra, extraWasInformed: extra ? d.extraWasInformed === 'yes' : null,
    comment: d.comment || null,
    // Sólo puntajes → se publica; con texto libre → moderación previa (difamación/extorsión)
    status: d.comment ? 'PENDING' : 'PUBLISHED' } });
  await audit(s.uid, 'REVIEW_SUBMIT', 'Appointment', a.id);
  revalidatePath('/paciente/turnos');
  return { ok: d.comment ? 'Gracias. Tu comentario será publicado luego de una revisión.' : 'Gracias por tu opinión.' };
}

export async function replyReview(fd: FormData) {
  const s = await requireRole('DOCTOR');
  const body = String(fd.get('body') ?? '').trim().slice(0, 600);
  const r = await db.review.findUnique({ where: { id: String(fd.get('id')) }, include: { doctor: true } });
  if (!r || r.doctor.userId !== s.uid || !body || findPII(body)) return;
  await db.reviewReply.upsert({ where: { reviewId: r.id }, create: { reviewId: r.id, body }, update: { body } });
  revalidatePath('/doctor/opiniones');
}
export async function requestReviewRevision(fd: FormData) {
  const s = await requireRole('DOCTOR');
  const r = await db.review.findUnique({ where: { id: String(fd.get('id')) }, include: { doctor: true } });
  if (!r || r.doctor.userId !== s.uid) return;
  await db.review.update({ where: { id: r.id }, data: { doctorFlagged: true } });
  await audit(s.uid, 'REVIEW_REVISION_REQUEST', 'Review', r.id);
  revalidatePath('/doctor/opiniones');
}
