import { db } from '@/lib/db';
import type { AppointmentType } from '@prisma/client';

/**
 * Zona horaria del consultorio. Argentina = UTC-3 fijo (sin horario de verano).
 * Para otros países, mapear por Country/Location (PLANIFICADO).
 */
export const TZ_OFFSET_MIN = -180;
export const toUtc = (y: number, m: number, d: number, minOfDay: number) =>
  new Date(Date.UTC(y, m, d, 0, minOfDay - TZ_OFFSET_MIN));
export const localParts = (date: Date) => {
  const l = new Date(date.getTime() + TZ_OFFSET_MIN * 60_000);
  return { y: l.getUTCFullYear(), m: l.getUTCMonth(), d: l.getUTCDate(), wd: l.getUTCDay(), min: l.getUTCHours() * 60 + l.getUTCMinutes() };
};
/** Valor de un <input type="datetime-local">, interpretado en la hora del consultorio y no en la del servidor. */
export function parseLocal(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const out = toUtc(y, mo - 1, d, h * 60 + mi); const p = localParts(out);
  return p.y === y && p.m === mo - 1 && p.d === d && p.min === h * 60 + mi ? out : null;
}
export const dayKey = (date: Date) => { const p = localParts(date); return `${p.y}-${String(p.m + 1).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
const ACTIVE = ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'] as const;

export type Slot = { startsAt: Date; endsAt: Date; type: AppointmentType };

/** Turnos libres de un médico para los próximos `days` días. */
export async function getAvailableSlots(doctorId: string, days = 14, from = new Date()): Promise<Slot[]> {
  const doctor = await db.doctor.findUnique({ where: { id: doctorId }, include: { availability: true } });
  if (!doctor || doctor.availability.length === 0) return [];
  const rangeEnd = new Date(from.getTime() + (days + 1) * 86_400_000);
  const [appts, blocks] = await Promise.all([
    db.appointment.findMany({ where: { doctorId, status: { in: [...ACTIVE] }, startsAt: { gte: from, lt: rangeEnd } }, select: { startsAt: true, endsAt: true } }),
    db.timeBlock.findMany({ where: { doctorId, endsAt: { gt: from }, startsAt: { lt: rangeEnd } } }),
  ]);
  const busy = [...appts, ...blocks].map((b) => [b.startsAt.getTime(), b.endsAt.getTime()] as const);
  const step = doctor.slotMinutes;
  const out: Slot[] = [];
  const base = localParts(from);
  for (let i = 0; i <= days; i++) {
    const dayStart = toUtc(base.y, base.m, base.d + i, 0);
    const wd = (base.wd + i) % 7;
    const dp = localParts(dayStart);
    for (const r of doctor.availability.filter((a) => a.weekday === wd)) {
      for (let t = r.startMin; t + step <= r.endMin; t += step) {
        const s = toUtc(dp.y, dp.m, dp.d, t);
        const e = new Date(s.getTime() + step * 60_000);
        if (s.getTime() < from.getTime() + 30 * 60_000) continue; // anticipación mínima 30'
        if (busy.some(([bs, be]) => s.getTime() < be && e.getTime() > bs)) continue;
        out.push({ startsAt: s, endsAt: e, type: r.type });
      }
    }
  }
  return out.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
