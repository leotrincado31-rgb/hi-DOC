import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { canAccessPatient } from '@/modules/clinical/access';
import { getAvailableSlots } from './slots';
import { notifyAppointment } from './notify';

/** Operaciones de agenda hechas por el PROFESIONAL (asistente). Siempre revalidan pertenencia y disponibilidad real en la base. */
export type AgendaResult = { ok: true; appointmentId: string } | { ok: false; error: string };
export const AGENDA_DAYS = 60;
type Actor = { uid: string; doctorId: string };
type Via = 'assistant' | 'manual';
const NO_VIDEO: AgendaResult = { ok: false, error: 'Ese horario es de videoconsulta y este paciente no tiene cuenta para ingresar. Elegí un horario presencial.' };
const hasNoAccount = async (patientId: string) => !!(await db.patient.findUnique({ where: { id: patientId }, select: { createdByDoctorId: true } }))?.createdByDoctorId;
const OPEN = ['SCHEDULED', 'CONFIRMED'] as const;
const TAKEN: AgendaResult = { ok: false, error: 'Ese horario acaba de ocuparse. Elegí otro.' };
const isOverlap = (e: unknown) => String(e).includes('appointment_no_overlap');
const findSlot = async (doctorId: string, startsAt: Date) => (await getAvailableSlots(doctorId, AGENDA_DAYS)).find((s) => s.startsAt.getTime() === startsAt.getTime());

export async function bookForPatient(a: Actor, patientId: string, startsAt: Date, opts: { via?: Via; reason?: string } = {}): Promise<AgendaResult> {
  if (!(await canAccessPatient(a.doctorId, patientId))) return { ok: false, error: 'Ese paciente no te autorizó o revocó el acceso.' };
  const slot = await findSlot(a.doctorId, startsAt); if (!slot) return { ok: false, error: 'Ese horario no está disponible en tu agenda.' };
  if (slot.type === 'VIRTUAL' && await hasNoAccount(patientId)) return NO_VIDEO;
  try {
    const x = await db.appointment.create({ data: { doctorId: a.doctorId, patientId, startsAt: slot.startsAt, endsAt: slot.endsAt, type: slot.type, videoRoom: slot.type === 'VIRTUAL' ? randomUUID() : null } });
    await audit(a.uid, 'APPT_BOOK', 'Appointment', x.id, { via: opts.via ?? 'assistant' });
    await notifyAppointment(x.id, 'APPT_CONFIRM', { byDoctor: true }).catch(() => {});
    return { ok: true, appointmentId: x.id };
  } catch (e) { if (isOverlap(e)) return TAKEN; throw e; }
}

const own = (a: Actor, id: string) => db.appointment.findFirst({ where: { id, doctorId: a.doctorId, status: { in: [...OPEN] }, startsAt: { gt: new Date() } } });

export async function rescheduleForDoctor(a: Actor, id: string, startsAt: Date, via: Via = 'assistant'): Promise<AgendaResult> {
  const cur = await own(a, id); if (!cur) return { ok: false, error: 'No encontré ese turno pendiente en tu agenda.' };
  const slot = await findSlot(a.doctorId, startsAt); if (!slot) return { ok: false, error: 'Ese horario no está disponible en tu agenda.' };
  if (slot.type === 'VIRTUAL' && await hasNoAccount(cur.patientId)) return NO_VIDEO;
  try {
    // La condición de estado evita pisar una cancelación que el paciente haga al mismo tiempo
    const r = await db.appointment.updateMany({ where: { id, doctorId: a.doctorId, status: { in: [...OPEN] } }, data: { startsAt: slot.startsAt, endsAt: slot.endsAt, type: slot.type, status: 'SCHEDULED', videoRoom: slot.type === 'VIRTUAL' ? cur.videoRoom ?? randomUUID() : null } satisfies Prisma.AppointmentUpdateManyMutationInput });
    if (!r.count) return { ok: false, error: 'El turno cambió mientras lo reprogramabas. Volvé a intentarlo.' };
  } catch (e) { if (isOverlap(e)) return TAKEN; throw e; }
  // Libera el recordatorio de la fecha anterior para que se envíe el de la nueva
  await db.emailOutbox.updateMany({ where: { kind: 'APPT_REMINDER', refId: id }, data: { refId: `${id}:${cur.startsAt.getTime()}:${Date.now()}` } });
  await audit(a.uid, 'APPT_RESCHEDULE', 'Appointment', id, { via, from: cur.startsAt.toISOString(), to: slot.startsAt.toISOString() });
  await notifyAppointment(id, 'APPT_RESCHEDULE', { byDoctor: true }).catch(() => {});
  return { ok: true, appointmentId: id };
}

export async function cancelForDoctor(a: Actor, id: string, via: Via = 'assistant'): Promise<AgendaResult> {
  if (!(await own(a, id))) return { ok: false, error: 'No encontré ese turno pendiente en tu agenda.' };
  const r = await db.appointment.updateMany({ where: { id, doctorId: a.doctorId, status: { in: [...OPEN] } }, data: { status: 'CANCELLED_BY_DOCTOR' } });
  if (!r.count) return { ok: false, error: 'El turno ya había sido cancelado.' };
  await audit(a.uid, 'APPT_CANCEL', 'Appointment', id, { via });
  await notifyAppointment(id, 'APPT_CANCEL').catch(() => {});
  return { ok: true, appointmentId: id };
}
