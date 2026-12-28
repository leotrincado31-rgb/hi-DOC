import { db } from '@/lib/db';
import { queueEmail } from '@/lib/mail';
const when = (d: Date) => new Intl.DateTimeFormat('es-AR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);

export async function notifyAppointment(appointmentId: string, kind: 'APPT_CONFIRM' | 'APPT_CANCEL' | 'APPT_REMINDER' | 'APPT_RESCHEDULE', opts: { byDoctor?: boolean } = {}) {
  const a = await db.appointment.findUnique({ where: { id: appointmentId }, include: { doctor: { include: { user: true } }, patient: { include: { user: true } } } });
  if (!a) return;
  const doc = `Dr/a. ${a.doctor.user.firstName} ${a.doctor.user.lastName}`;
  const mode = a.type === 'VIRTUAL' ? 'Videoconsulta (ingresá desde "Mis turnos")' : 'Presencial';
  const copy = {
    APPT_CONFIRM: [`Turno confirmado con ${doc}`, `Hola ${a.patient.user.firstName}, tu turno con ${doc} es el ${when(a.startsAt)}. Modalidad: ${mode}.`],
    APPT_CANCEL: [`Turno cancelado con ${doc}`, `Tu turno del ${when(a.startsAt)} con ${doc} fue cancelado. Podés reservar otro desde HI DOC!.`],
    APPT_RESCHEDULE: [`Turno reprogramado con ${doc}`, `Hola ${a.patient.user.firstName}, tu turno con ${doc} cambió de horario: ahora es el ${when(a.startsAt)}. Modalidad: ${mode}. Si no te sirve, podés cancelarlo desde "Mis turnos".`],
    APPT_REMINDER: [`Recordatorio: turno mañana con ${doc}`, `Te recordamos tu turno con ${doc}: ${when(a.startsAt)}. Modalidad: ${mode}.`],
  }[kind];
  // Un turno puede reprogramarse varias veces: cada cambio es un aviso distinto
  await queueEmail(kind, kind === 'APPT_RESCHEDULE' ? `${a.id}:${a.updatedAt.getTime()}` : a.id, a.patient.user.email, copy[0], copy[1] + '\n\nHI DOC!');
  if (kind === 'APPT_CONFIRM' && !opts.byDoctor) await queueEmail('APPT_CONFIRM_DR', a.id, a.doctor.user.email, 'Nuevo turno reservado', `${a.patient.user.firstName} ${a.patient.user.lastName} reservó el ${when(a.startsAt)} (${mode}).\n\nHI DOC!`);
}
