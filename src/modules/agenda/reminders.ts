import { db } from '@/lib/db';
import { localParts, toUtc } from './slots';
import { notifyAppointment } from './notify';

export const tomorrow = (now = new Date()) => { const p = localParts(now); return { from: toUtc(p.y, p.m, p.d + 1, 0), to: toUtc(p.y, p.m, p.d + 2, 0) }; };

/** Emails de los turnos de mañana. Se puede correr una vez por día o cada hora: cada turno se avisa una sola vez y nunca antes de las 9. */
export async function sendReminders(now = new Date(), doctorId?: string) {
  if (localParts(now).min < 9 * 60) return 0;
  const { from, to } = tomorrow(now);
  const list = await db.appointment.findMany({ where: { doctorId, startsAt: { gte: from, lt: to }, status: { in: ['SCHEDULED', 'CONFIRMED'] } }, select: { id: true } });
  for (const a of list) await notifyAppointment(a.id, 'APPT_REMINDER');
  return list.length;
}
