'use server';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { currentStaff, doctorStaff } from '@/modules/staff/access';
import { waNumber } from './whatsapp';
import { bookForPatient, rescheduleForDoctor, rescheduleByPatient } from './service';
import { revalidatePath } from 'next/cache';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { encryptField } from '@/lib/crypto';
import { audit } from '@/lib/audit';
import { getAvailableSlots, parseLocal } from './slots';
import { randomUUID } from 'node:crypto';
import { notifyAppointment } from './notify';

export type ActionState = { error?: string; ok?: string } | undefined;

type Inv = { data: { invoiceStatus?: string; invoiceName?: string; invoiceTaxIdEnc?: string | null; invoiceCondition?: string } };
/** Factura opcional que elige el paciente (la emite el médico fuera de la app). */
function parseInvoice(fd: FormData): Inv | { error: string } {
  if (fd.get('wantInvoice') !== 'on') return { data: {} };
  const name = String(fd.get('invoiceName') ?? '').trim(); const tax = String(fd.get('invoiceTaxId') ?? '').replace(/[\s.-]/g, ''); const cond = String(fd.get('invoiceCondition') ?? '');
  if (name.length < 3 || name.length > 120) return { error: 'Factura: ingresá el nombre o razón social' };
  if (!/^\d{7,11}$/.test(tax)) return { error: 'Factura: ingresá un DNI, CUIL o CUIT válido (sólo números)' };
  if (!['CONSUMIDOR_FINAL', 'MONOTRIBUTO', 'RESP_INSCRIPTO', 'EXENTO'].includes(cond)) return { error: 'Factura: elegí tu condición frente al IVA' };
  return { data: { invoiceStatus: 'REQUESTED', invoiceName: name, invoiceTaxIdEnc: encryptField(tax), invoiceCondition: cond } };
}

export async function bookAppointment(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole('PATIENT');
  const p = z.object({ doctorId: z.string(), startsAt: z.coerce.date(), type: z.enum(['IN_PERSON', 'VIRTUAL']), reason: z.string().max(300).optional() }).safeParse(Object.fromEntries(fd));
  const inv = parseInvoice(fd); if ('error' in inv) return inv;
  if (!p.success) return { error: 'Datos de turno inválidos' };
  const patient = await db.patient.findUnique({ where: { userId: s.uid } });
  if (!patient) return { error: 'Perfil de paciente no encontrado' };
  // Reglas de reserva: el paciente debe tener teléfono cargado; el médico debe tener su email confirmado (perfil publicable)
  const [me, doc] = await Promise.all([db.user.findUniqueOrThrow({ where: { id: s.uid } }), db.doctor.findUnique({ where: { id: p.data.doctorId }, include: { user: true } })]);
  if (!doc || !doc.user.active || !doc.user.emailVerified) return { error: 'Este profesional no está disponible para reservar.' };
  if (!me.phone) return { error: 'Para reservar necesitás cargar tu teléfono en «Mis datos» (te avisamos ahí por tu turno).' };
  // Re-validar contra la disponibilidad real (no confiar en el cliente)
  const slots = await getAvailableSlots(p.data.doctorId, 30);
  const slot = slots.find((x) => x.startsAt.getTime() === p.data.startsAt.getTime());
  if (!slot) return { error: 'Ese horario ya no está disponible. Elegí otro.' };
  try {
    const appt = await db.appointment.create({
      data: { doctorId: p.data.doctorId, patientId: patient.id, startsAt: slot.startsAt, endsAt: slot.endsAt, type: slot.type, reason: p.data.reason,
        videoRoom: slot.type === 'VIRTUAL' ? randomUUID() : null, ...inv.data },
    });
    // Reservar con un médico crea la relación asistencial: habilita acceso a la HC (revocable por el paciente)
    await db.patientAccessGrant.upsert({
      where: { patientId_doctorId: { patientId: patient.id, doctorId: p.data.doctorId } },
      create: { patientId: patient.id, doctorId: p.data.doctorId }, update: { revokedAt: null },
    });
    await audit(s.uid, 'APPT_BOOK', 'Appointment', appt.id);
    await notifyAppointment(appt.id, 'APPT_CONFIRM').catch(() => {});
  } catch (e) {
    // La restricción EXCLUDE de la BD frena dobles reservas concurrentes
    if (e instanceof Prisma.PrismaClientKnownRequestError || String(e).includes('appointment_no_overlap')) return { error: 'Ese horario acaba de ser reservado. Elegí otro.' };
    throw e;
  }
  revalidatePath('/paciente/turnos');
  return { ok: 'Turno reservado. Lo ves en “Mis turnos”.' };
}

const refresh = () => { for (const p of ['/paciente/turnos', '/doctor', '/secretaria']) revalidatePath(p, 'layout'); };

export async function cancelAppointment(fd: FormData) {
  const s = await requireRole('PATIENT', 'DOCTOR', 'SECRETARY');
  const id = String(fd.get('id'));
  const a = await db.appointment.findUnique({ where: { id }, include: { patient: true, doctor: true } });
  if (!a) return;
  const byPatient = s.role === 'PATIENT' && a.patient.userId === s.uid;
  const byStaff = (s.role === 'DOCTOR' && a.doctor.userId === s.uid) || (s.role === 'SECRETARY' && (await currentStaff()).actor.doctorId === a.doctorId);
  if (!byPatient && !byStaff) return; // sin permiso
  if (!['SCHEDULED', 'CONFIRMED'].includes(a.status)) return;
  await db.appointment.update({ where: { id }, data: { status: byPatient ? 'CANCELLED_BY_PATIENT' : 'CANCELLED_BY_DOCTOR' } });
  await audit(s.uid, 'APPT_CANCEL', 'Appointment', id);
  await notifyAppointment(id, 'APPT_CANCEL').catch(() => {});
  refresh();
}

export async function setAppointmentStatus(fd: FormData) {
  const { actor } = await currentStaff();
  const id = String(fd.get('id'));
  // Sólo el profesional puede dar un turno por atendido
  const status = z.enum(actor.secretary ? ['CONFIRMED', 'NO_SHOW'] : ['CONFIRMED', 'NO_SHOW', 'COMPLETED']).parse(fd.get('status'));
  const a = await db.appointment.findUnique({ where: { id } });
  if (!a || a.doctorId !== actor.doctorId || !['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'].includes(a.status)) return;
  if (actor.secretary && a.status === 'IN_PROGRESS') return;
  await db.appointment.update({ where: { id }, data: { status, ...(status === 'COMPLETED' ? { reviewToken: randomUUID() } : {}) } });
  await audit(actor.uid, 'APPT_STATUS', 'Appointment', id, { status });
  refresh();
}

/** Reprogramación por el propio paciente, desde «Mis turnos». */
export async function patientReschedule(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole('PATIENT');
  const startsAt = new Date(String(fd.get('startsAt') ?? ''));
  if (Number.isNaN(startsAt.getTime())) return { error: 'Elegí un horario.' };
  const r = await rescheduleByPatient(s.uid, String(fd.get('id') ?? ''), startsAt);
  if (!r.ok) return { error: r.error };
  refresh();
  redirect('/paciente/turnos');
}

const rule = z.object({ weekday: z.coerce.number().int().min(0).max(6), start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/), type: z.enum(['IN_PERSON', 'VIRTUAL']) });
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

export async function addAvailability(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole('DOCTOR');
  const p = rule.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: 'Horario inválido' };
  const startMin = toMin(p.data.start), endMin = toMin(p.data.end);
  if (endMin <= startMin) return { error: 'La hora de fin debe ser posterior al inicio' };
  const doc = await db.doctor.findUniqueOrThrow({ where: { userId: s.uid } });
  const overlap = await db.availabilityRule.findFirst({ where: { doctorId: doc.id, weekday: p.data.weekday, startMin: { lt: endMin }, endMin: { gt: startMin } } });
  if (overlap) return { error: 'Se superpone con otro bloque horario de ese día' };
  await db.availabilityRule.create({ data: { doctorId: doc.id, weekday: p.data.weekday, startMin, endMin, type: p.data.type } });
  revalidatePath('/doctor/agenda');
  return { ok: 'Horario agregado' };
}
export async function removeAvailability(fd: FormData) {
  const s = await requireRole('DOCTOR');
  const doc = await db.doctor.findUniqueOrThrow({ where: { userId: s.uid } });
  await db.availabilityRule.deleteMany({ where: { id: String(fd.get('id')), doctorId: doc.id } });
  revalidatePath('/doctor/agenda');
}
export async function addTimeBlock(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole('DOCTOR');
  const p = z.object({ from: z.string(), to: z.string(), reason: z.string().max(100).optional() }).safeParse(Object.fromEntries(fd));
  const from = p.success ? parseLocal(p.data.from) : null, to = p.success ? parseLocal(p.data.to) : null;
  if (!p.success || !from || !to || to <= from) return { error: 'Rango de fechas inválido' };
  const doc = await db.doctor.findUniqueOrThrow({ where: { userId: s.uid } });
  await db.timeBlock.create({ data: { doctorId: doc.id, startsAt: from, endsAt: to, reason: p.data.reason } });
  revalidatePath('/doctor/agenda');
  return { ok: 'Bloqueo creado' };
}
export async function removeTimeBlock(fd: FormData) {
  const s = await requireRole('DOCTOR');
  const doc = await db.doctor.findUniqueOrThrow({ where: { userId: s.uid } });
  await db.timeBlock.deleteMany({ where: { id: String(fd.get('id')), doctorId: doc.id } });
  revalidatePath('/doctor/agenda');
}

/** Turno dado a mano por el profesional. */
export async function doctorBook(_: ActionState, fd: FormData): Promise<ActionState> {
  const { actor, base } = await currentStaff();
  const startsAt = new Date(String(fd.get('startsAt') ?? ''));
  if (Number.isNaN(startsAt.getTime())) return { error: 'Elegí un horario.' };
  const reason = String(fd.get('reason') ?? '').trim().slice(0, 300) || undefined;
  const r = await bookForPatient(actor, String(fd.get('patientId') ?? ''), startsAt, { via: 'manual', reason });
  if (!r.ok) return { error: r.error };
  refresh();
  redirect(`${base}/agenda/turno/${r.appointmentId}`);
}

export async function doctorReschedule(_: ActionState, fd: FormData): Promise<ActionState> {
  const { actor, base } = await currentStaff();
  const startsAt = new Date(String(fd.get('startsAt') ?? ''));
  if (Number.isNaN(startsAt.getTime())) return { error: 'Elegí un horario.' };
  const id = String(fd.get('id') ?? '');
  const r = await rescheduleForDoctor(actor, id, startsAt, 'manual');
  if (!r.ok) return { error: r.error };
  refresh();
  return { ok: 'Turno reprogramado.' };
}

/** Número del consultorio desde el que se avisa a los pacientes. Vacío = quitarlo. Sólo el profesional. */
export async function saveWhatsapp(_: ActionState, fd: FormData): Promise<ActionState> {
  const { actor } = await doctorStaff();
  const raw = String(fd.get('whatsapp') ?? '').trim();
  const whatsapp = raw ? waNumber(raw) : null;
  if (raw && !whatsapp) return { error: 'Número incompleto: escribilo con código de área, por ejemplo 264 412 3456.' };
  await db.doctor.update({ where: { id: actor.doctorId }, data: { whatsapp } });
  await audit(actor.uid, 'DOCTOR_WHATSAPP', 'Doctor', actor.doctorId);
  revalidatePath('/doctor/agenda', 'layout');
  return { ok: whatsapp ? 'Número guardado.' : 'Número quitado.' };
}
/** Deja asentado que se abrió el recordatorio. No prueba que se haya enviado: eso sólo lo sabe WhatsApp. */
export async function markWhatsapp(id: string) {
  const { actor, base } = await currentStaff();
  const a = await db.appointment.findFirst({ where: { id: String(id), doctorId: actor.doctorId }, select: { id: true, startsAt: true } });
  if (!a) return;
  await audit(actor.uid, 'APPT_WHATSAPP', 'Appointment', a.id, { startsAt: a.startsAt.toISOString() });
  revalidatePath(`${base}/agenda`, 'layout');
}
