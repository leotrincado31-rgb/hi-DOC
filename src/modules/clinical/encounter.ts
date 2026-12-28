import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { encryptField } from '@/lib/crypto';
import { canAccessPatient } from './access';
import { DX_KINDS } from './diagnoses';
import { parseVitals } from './vitals';

const text = (max: number) => z.string().max(max).default('');
export const encounterInput = z.object({
  encounterId: z.string(), rev: z.number().int().min(0), usedAi: z.boolean().default(false),
  reason: text(2000), presentIllness: text(8000), history: text(8000), exam: text(8000), impression: text(4000), plan: text(8000),
  diagnoses: z.array(z.object({ label: z.string().max(200), kind: z.enum(DX_KINDS) })).max(20).default([]),
  vitals: z.record(z.string(), z.string().max(12)).default({}),
});
export type EncounterInput = z.input<typeof encounterInput>;
export type SaveResult = { ok: true; rev: number; warning?: string } | { ok: false; error: string };
type Actor = { uid: string; doctorId: string };
const LOG_EVERY = 10 * 60_000;

/**
 * Guarda el borrador o firma la consulta. `rev` impide que una pantalla vieja (otra pestaña, botón «atrás»)
 * pise texto más nuevo, y la condición DRAFT impide que un guardado automático atrasado modifique una consulta firmada.
 */
export async function persistEncounter(a: Actor, raw: unknown, intent: 'auto' | 'draft' | 'sign'): Promise<SaveResult> {
  const p = encounterInput.safeParse(raw);
  if (!p.success) return { ok: false, error: 'Datos inválidos' };
  const d = p.data;
  const cur = await db.encounter.findUnique({ where: { id: d.encounterId } });
  if (!cur || cur.doctorId !== a.doctorId) return { ok: false, error: 'Consulta no encontrada' };
  if (cur.status === 'SIGNED') return { ok: false, error: 'La consulta ya fue firmada y no puede modificarse.' };
  if (!(await canAccessPatient(a.doctorId, cur.patientId))) return { ok: false, error: 'No tenés autorización de este paciente para acceder a su historia clínica.' };
  const { values, invalid } = parseVitals(d.vitals);
  const badVitals = invalid.length ? `Revisá: ${invalid.join(', ')} (fuera de rango).` : undefined;
  if (badVitals && intent !== 'auto') return { ok: false, error: badVitals };
  const sign = intent === 'sign';
  if (sign && !d.reason.trim()) return { ok: false, error: 'El motivo de consulta es obligatorio para firmar.' };
  const dx = d.diagnoses.map((x) => ({ label: x.label.trim(), kind: x.kind })).filter((x) => x.label);

  const saved = await db.$transaction(async (tx) => {
    // Primero la fila de la consulta: la bloquea y comprueba que nadie la haya cambiado
    const r = await tx.encounter.updateMany({ where: { id: cur.id, status: 'DRAFT', rev: d.rev }, data: {
      reasonEnc: encryptField(d.reason), presentIllnessEnc: encryptField(d.presentIllness), historyEnc: encryptField(d.history),
      examEnc: encryptField(d.exam), impressionEnc: encryptField(d.impression), planEnc: encryptField(d.plan),
      vitalsEnc: Object.keys(values).length ? encryptField(JSON.stringify(values)) : null,
      status: sign ? 'SIGNED' : 'DRAFT', signedAt: sign ? new Date() : null, createdByAi: d.usedAi || cur.createdByAi, rev: { increment: 1 } } });
    if (!r.count) return false;
    await tx.diagnosis.deleteMany({ where: { encounterId: cur.id } });
    if (dx.length) await tx.diagnosis.createMany({ data: dx.map((x) => ({ ...x, encounterId: cur.id })) });
    // Minimización de datos: al firmar se elimina la transcripción de trabajo de la IA
    if (sign) await tx.aiSession.updateMany({ where: { encounterId: cur.id }, data: { transcriptEnc: null, endedAt: new Date() } });
    return true;
  });
  if (!saved) return { ok: false, error: 'Esta consulta cambió en otra pantalla. Recargá la página antes de seguir (copiá primero lo que no quieras perder).' };

  if (sign && cur.appointmentId) await completeAppointment(a, cur.appointmentId);
  if (intent !== 'auto' || !(await db.auditLog.findFirst({ where: { userId: a.uid, action: 'HC_WRITE', entityId: cur.id, createdAt: { gt: new Date(Date.now() - LOG_EVERY) } } })))
    await audit(a.uid, sign ? 'HC_SIGN' : 'HC_WRITE', 'Encounter', cur.id);
  return { ok: true, rev: d.rev + 1, warning: badVitals };
}

async function completeAppointment(a: Actor, id: string) {
  const appt = await db.appointment.findFirst({ where: { id, doctorId: a.doctorId, status: { in: ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'] } } });
  if (!appt) return;
  await db.appointment.update({ where: { id }, data: { status: 'COMPLETED', reviewToken: appt.reviewToken ?? randomUUID() } });
  await audit(a.uid, 'APPT_STATUS', 'Appointment', id, { status: 'COMPLETED' });
}

/**
 * Abre el borrador de la consulta (o crea uno). Si viene de un turno presencial de hoy, el turno pasa a «En consulta».
 * Devuelve null si el profesional no tiene acceso al paciente.
 */
export async function openEncounter(a: Actor, patientId: string, appointmentId: string | null, now = new Date()) {
  if (!(await canAccessPatient(a.doctorId, patientId))) return null;
  // El turno llega desde el formulario: sólo vale si es de este profesional y de este paciente
  const appt = appointmentId ? await db.appointment.findFirst({ where: { id: appointmentId, doctorId: a.doctorId, patientId } }) : null;
  const linked = appt ? await db.encounter.findUnique({ where: { appointmentId: appt.id } }) : null;
  const open = linked ?? (appt ? null : await db.encounter.findFirst({ where: { doctorId: a.doctorId, patientId, status: 'DRAFT' }, orderBy: { startedAt: 'desc' } }));
  const e = open ?? await db.encounter.create({ data: { patientId, doctorId: a.doctorId, appointmentId: appt?.id } });
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(d);
  if (appt && e.status === 'DRAFT' && appt.type === 'IN_PERSON' && ['SCHEDULED', 'CONFIRMED'].includes(appt.status) && day(appt.startsAt) === day(now)) {
    await db.appointment.update({ where: { id: appt.id }, data: { status: 'IN_PROGRESS' } });
    await audit(a.uid, 'APPT_STATUS', 'Appointment', appt.id, { status: 'IN_PROGRESS' });
  }
  await audit(a.uid, open ? 'HC_RESUME' : 'HC_START', 'Encounter', e.id);
  return e.id;
}
