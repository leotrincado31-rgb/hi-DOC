import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { currentDoctor, canAccessPatient } from '@/modules/clinical/access';
import { decryptField } from '@/lib/crypto';
import { limitsFor } from '@/modules/billing/limits';
import { getAnalyzerFor } from '@/modules/ai/registry';
import { PageTitle } from '@/components/Shell';
import { ConsultForm } from '../ConsultForm';
import type { DxKind } from '@/modules/clinical/diagnoses';

export default async function Editor({ params }: { params: Promise<{ id: string; eid: string }> }) {
  const { doctor } = await currentDoctor(); const { id, eid } = await params;
  const e = await db.encounter.findUnique({ where: { id: eid }, include: { diagnoses: true, appointment: true, patient: { include: { user: true } }, aiSession: { include: { suggestions: { orderBy: { createdAt: 'asc' } } } } } });
  if (!e || e.doctorId !== doctor.id || e.patientId !== id || !(await canAccessPatient(doctor.id, id))) notFound();
  if (e.status === 'SIGNED') return (<><PageTitle title="Consulta firmada" /><p className="card text-sm">Esta consulta ya fue firmada y no puede modificarse.</p></>);
  const limits = await limitsFor(doctor.id);
  const s = e.aiSession;
  return (<><PageTitle title={`Consulta · ${e.patient.user.firstName} ${e.patient.user.lastName}`} sub="Las notas se almacenan cifradas y se guardan solas. Firmá al terminar." />
    <ConsultForm key={e.id} encounterId={e.id} patientId={id} appointmentId={e.appointmentId} rev={e.rev} initial={{ reason: decryptField(e.reasonEnc), presentIllness: decryptField(e.presentIllnessEnc), history: decryptField(e.historyEnc), exam: decryptField(e.examEnc),
      impression: decryptField(e.impressionEnc), plan: decryptField(e.planEnc), diagnoses: e.diagnoses.map((d) => ({ label: d.label, kind: d.kind as DxKind })), vitals: e.vitalsEnc ? Object.fromEntries(Object.entries(JSON.parse(decryptField(e.vitalsEnc))).map(([k, v]) => [k, String(v)])) : {} }}
      ai={{ enabled: limits.aiEnabled, engineLabel: (await getAnalyzerFor(doctor.id)).analyzer.label, active: !!s && !s.endedAt, audioConsent: !!s?.audioConsent, transcript: s ? decryptField(s.transcriptEnc) : '', autoAnalyze: !!s && !s.endedAt && !!s.transcriptEnc && !s.suggestions.length && e.appointment?.callAi === 'GRANTED' && !!e.appointment.callEndedAt,
        suggestions: (s?.suggestions ?? []).map((x) => ({ id: x.id, kind: x.kind, content: x.content, rationale: x.rationale, evidenceLevel: x.evidenceLevel, sourceRef: x.sourceRef, status: x.status })) }} /></>);
}
