import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { decryptField, encryptField } from '@/lib/crypto';

/** Estado del permiso del PACIENTE para transcribir su videoconsulta. Sólo él puede otorgarlo o retirarlo, desde su propia pantalla. */
export type CallAiStatus = 'NONE' | 'REQUESTED' | 'GRANTED' | 'DENIED' | 'REVOKED';
export const MAX_TRANSCRIPT = 40_000;

/** El paciente acepta: abre (o retoma) el borrador de consulta del turno y habilita HI DOC! AI con audio. */
export async function grantCallAi(appt: { id: string; doctorId: string; patientId: string }, patientUserId: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const r = await tx.appointment.updateMany({ where: { id: appt.id, callAi: 'REQUESTED', callEndedAt: null }, data: { callAi: 'GRANTED' } });
    if (!r.count) return false;
    const enc = await tx.encounter.upsert({ where: { appointmentId: appt.id }, create: { appointmentId: appt.id, doctorId: appt.doctorId, patientId: appt.patientId }, update: {} });
    if (enc.status !== 'DRAFT') throw new Error('La consulta ya fue firmada');
    const mk = (type: 'AI_ASSIST' | 'AUDIO_PROCESSING') => tx.consent.create({ data: { userId: patientUserId, type, version: '2026-12', granted: true, appointmentId: appt.id, encounterId: enc.id } });
    const consent = await mk('AI_ASSIST'); await mk('AUDIO_PROCESSING');
    const data = { endedAt: null, patientConsentId: consent.id, audioConsent: true };
    await tx.aiSession.upsert({ where: { encounterId: enc.id }, create: { doctorId: appt.doctorId, encounterId: enc.id, ...data }, update: data });
    return true;
  });
}

/** El paciente retira el permiso: se borra lo transcripto y las sugerencias pendientes. No toca lo que el médico ya escribió o firmó. */
export async function revokeCallAi(appt: { id: string }, patientUserId: string) {
  await db.$transaction(async (tx) => {
    const r = await tx.appointment.updateMany({ where: { id: appt.id, callAi: 'GRANTED' }, data: { callAi: 'REVOKED' } }); if (!r.count) return;
    const enc = await tx.encounter.findUnique({ where: { appointmentId: appt.id }, include: { aiSession: true } });
    await tx.consent.createMany({ data: (['AI_ASSIST', 'AUDIO_PROCESSING'] as const).map((type) => ({ userId: patientUserId, type, version: '2026-12', granted: false, appointmentId: appt.id, encounterId: enc?.id })) });
    if (enc?.aiSession) { await tx.aiSession.update({ where: { id: enc.aiSession.id }, data: { transcriptEnc: null, audioConsent: false, endedAt: new Date() } }); await tx.aiSuggestion.deleteMany({ where: { sessionId: enc.aiSession.id, status: 'PROPOSED' } }); }
  });
}

/** Agrega un tramo a la transcripción cifrada. Bloquea la fila para no perder tramos simultáneos y revalida el permiso dentro de la transacción. */
export async function appendTranscript(appointmentId: string, line: string): Promise<'ok' | 'revoked' | 'full'> {
  return db.$transaction(async (tx) => {
    const [a] = await tx.$queryRaw<{ callAi: string }[]>(Prisma.sql`SELECT "callAi" FROM "Appointment" WHERE id = ${appointmentId} FOR UPDATE`);
    if (a?.callAi !== 'GRANTED') return 'revoked';
    const s = await tx.aiSession.findFirst({ where: { encounter: { appointmentId, status: 'DRAFT' }, endedAt: null, audioConsent: true } }); if (!s) return 'revoked';
    const cur = s.transcriptEnc ? decryptField(s.transcriptEnc) : '';
    if (cur.length + line.length > MAX_TRANSCRIPT) return 'full';
    await tx.aiSession.update({ where: { id: s.id }, data: { transcriptEnc: encryptField(cur ? `${cur}\n${line}` : line) } });
    return 'ok';
  });
}
