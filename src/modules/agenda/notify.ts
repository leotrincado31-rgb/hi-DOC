import { db } from '@/lib/db';
import { queueEmail } from '@/lib/mail';
import { patientEmail } from '@/modules/patients/contact';
const when = (d: Date) => new Intl.DateTimeFormat('es-AR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);

export async function notifyAppointment(appointmentId: string, kind: 'APPT_CONFIRM' | 'APPT_CANCEL' | 'APPT_REMINDER' | 'APPT_RESCHEDULE', opts: { byDoctor?: boolean } = {}) {
  const a = await db.appointment.findUnique({ where: { id: appointmentId }, include: { doctor: { include: { user: true } }, patient: { include: { user: true } } } });
  if (!a) return;
  const doc = `Dr/a. ${a.doctor.user.firstName} ${a.doctor.user.lastName}`;
  const mode = a.type === 'VIRTUAL' ? 'Videoconsulta (ingresá desde "Mis turnos")' : 'Presencial';
  const managed = !!a.patient.createdByDoctorId; // sin cuenta: no puede entrar a HI DOC!
  const to = patientEmail(a.patient);
  const contact = a.doctor.whatsapp ? ` Si no podés asistir, avisale al consultorio por WhatsApp: https://wa.me/${a.doctor.whatsapp}` : '';
  const copy = {
    APPT_CONFIRM: [`Turno confirmado con ${doc}`, `Hola ${a.patient.user.firstName}, tu turno con ${doc} es el ${when(a.startsAt)}. Modalidad: ${mode}.`],
    APPT_CANCEL: [`Turno cancelado con ${doc}`, `Tu turno del ${when(a.startsAt)} con ${doc} fue cancelado. ${managed ? 'Para pedir otro, comunicate con el consultorio.' : 'Podés reservar otro desde HI DOC!.'}`],
    APPT_RESCHEDULE: [`Turno reprogramado con ${doc}`, `Hola ${a.patient.user.firstName}, tu turno con ${doc} cambió de horario: ahora es el ${when(a.startsAt)}. Modalidad: ${mode}. ${managed ? 'Si no te sirve, comunicate con el consultorio.' : 'Si no te sirve, podés cancelarlo desde "Mis turnos".'}`],
    APPT_REMINDER: [`Recordatorio: turno mañana con ${doc}`, `Te recordamos tu turno con ${doc}: ${when(a.startsAt)}. Modalidad: ${mode}.${contact}`],
  }[kind];
  // Un turno puede reprogramarse varias veces: cada cambio es un aviso distinto
  if (to) await queueEmail(kind, kind === 'APPT_RESCHEDULE' ? `${a.id}:${a.updatedAt.getTime()}` : kind === 'APPT_REMINDER' ? `${a.id}:${a.startsAt.getTime()}` : a.id, to, copy[0], copy[1] + '\n\nHI DOC!');
  if (kind === 'APPT_RESCHEDULE' && !opts.byDoctor) await queueEmail('APPT_RESCHEDULE_DR', `${a.id}:${a.updatedAt.getTime()}`, a.doctor.user.email, 'Un paciente reprogramó su turno', `${a.patient.user.firstName} ${a.patient.user.lastName} pasó su turno al ${when(a.startsAt)} (${mode}).\n\nHI DOC!`);
  if (kind === 'APPT_CONFIRM' && !opts.byDoctor) await queueEmail('APPT_CONFIRM_DR', a.id, a.doctor.user.email, 'Nuevo turno reservado', `${a.patient.user.firstName} ${a.patient.user.lastName} reservó el ${when(a.startsAt)} (${mode}).\n\nHI DOC!`);
}
