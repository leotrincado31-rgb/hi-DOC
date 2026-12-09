import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';
import { canAccessPatient } from '@/modules/clinical/access';
import { limitsFor } from '@/modules/billing/limits';

/**
 * Autoriza el uso de HI DOC! AI sobre una consulta: sesión de MÉDICO dueño de la consulta, consulta en borrador, autorización del
 * paciente vigente, plan con IA habilitada y Origin válido (anti-CSRF). La IA nunca opera sobre consultas ajenas o ya firmadas.
 */
export async function aiContext(req: Request, eid: string, opts: { needSession?: boolean } = {}) {
  const o = req.headers.get('origin');
  if (req.method !== 'GET' && (!o || new URL(o).host !== req.headers.get('host'))) return new NextResponse('Origen no permitido', { status: 403 });
  const s = await getSession();
  if (!s || s.role !== 'DOCTOR') return new NextResponse('No autorizado', { status: 401 });
  const doctor = await db.doctor.findUnique({ where: { userId: s.uid } });
  const enc = await db.encounter.findUnique({ where: { id: eid }, include: { patient: { include: { user: true, allergies: true, medications: { where: { active: true } } } }, aiSession: true } });
  if (!doctor || !enc || enc.doctorId !== doctor.id) return new NextResponse('No encontrado', { status: 404 });
  if (enc.status !== 'DRAFT') return new NextResponse('La consulta ya fue firmada', { status: 409 });
  if (!(await canAccessPatient(doctor.id, enc.patientId))) return new NextResponse('Sin autorización del paciente', { status: 403 });
  const limits = await limitsFor(doctor.id);
  if (!limits.aiEnabled) return new NextResponse('HI DOC! AI requiere el plan Premium', { status: 402 });
  if (opts.needSession && (!enc.aiSession || enc.aiSession.endedAt)) return new NextResponse('Activá HI DOC! AI primero', { status: 409 });
  return { uid: s.uid, doctor, enc, limits };
}
export const isErr = (c: unknown): c is NextResponse => c instanceof NextResponse;
