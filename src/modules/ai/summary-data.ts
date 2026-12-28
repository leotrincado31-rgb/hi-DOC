import { db } from '@/lib/db';
import { decryptField } from '@/lib/crypto';
import { dxText } from '@/modules/clinical/diagnoses';
import { DOC_LABEL } from '@/modules/documents/pdf';
import type { SummaryInput, SummaryPeriod, SummaryRecord } from './summary';

/**
 * Reúne la historia que ESTE profesional ya puede ver en pantalla: sus consultas firmadas completas; de otros colegas, sólo fecha y diagnósticos.
 * Los borradores no se resumen (todavía no son historia clínica).
 */
export async function loadSummaryInput(doctorId: string, patientId: string, period: SummaryPeriod, now = new Date()): Promise<SummaryInput> {
  const p = await db.patient.findUniqueOrThrow({ where: { id: patientId }, include: { user: true, allergies: true, medications: { where: { active: true } } } });
  const where = { patientId, status: 'SIGNED' as const };
  let since: Date | undefined;
  if (period === 'year') since = new Date(now.getTime() - 365 * 86_400_000);
  if (period === 'last') since = (await db.encounter.findFirst({ where: { ...where, doctorId }, orderBy: { startedAt: 'desc' } }))?.startedAt ?? now;
  const [encs, docs, gen] = await Promise.all([
    db.encounter.findMany({ where: { ...where, ...(since ? { startedAt: { gte: since } } : {}) }, include: { diagnoses: true } }),
    db.medicalDocument.findMany({ where: { patientId, ...(since ? { createdAt: { gte: since } } : {}) } }),
    db.generatedDocument.findMany({ where: { patientId, doctorId, ...(since ? { issuedAt: { gte: since } } : {}) } }),
  ]);
  const records: SummaryRecord[] = [
    ...encs.map((e): SummaryRecord => { const mine = e.doctorId === doctorId; const d = (v: string | null) => (mine && v ? decryptField(v) : undefined);
      return { date: e.startedAt, kind: 'ENCOUNTER', mine, diagnoses: e.diagnoses.map(dxText), reason: d(e.reasonEnc), presentIllness: d(e.presentIllnessEnc), history: d(e.historyEnc), exam: d(e.examEnc), impression: d(e.impressionEnc), plan: d(e.planEnc) }; }),
    ...docs.map((m): SummaryRecord => ({ date: m.takenAt ?? m.createdAt, kind: 'DOCUMENT', mine: true, diagnoses: [], title: m.title, category: m.category })),
    ...gen.map((g): SummaryRecord => ({ date: g.issuedAt, kind: 'DOCUMENT', mine: true, diagnoses: [], title: DOC_LABEL[g.type], category: g.type })),
  ];
  return { records, allergies: p.allergies.map((a) => a.substance), medications: p.medications.map((m) => [m.name, m.dose, m.frequency].filter(Boolean).join(' ')), background: '',
    ageYears: p.birthDate ? Math.floor((now.getTime() - p.birthDate.getTime()) / 31_557_600_000) : null, sex: p.sex,
    identifiers: [p.user.firstName, p.user.lastName, p.documentNumber, p.insuranceNumber].filter((x): x is string => !!x) };
}

const SCOPE = 'ai-summary';
/** Consentimiento vigente del paciente para que ESTE médico resuma su historia con IA externa (cuenta el último registro; el paciente puede revocarlo). */
export async function hasSummaryConsent(patientUserId: string, doctorUserId: string) {
  const c = await db.consent.findFirst({ where: { userId: patientUserId, type: 'AI_ASSIST', version: SCOPE, recordedBy: doctorUserId }, orderBy: { createdAt: 'desc' } });
  return !!c?.granted;
}
export const setSummaryConsent = (patientUserId: string, doctorUserId: string, granted: boolean) =>
  db.consent.create({ data: { userId: patientUserId, type: 'AI_ASSIST', version: SCOPE, granted, recordedBy: doctorUserId } });
