import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { aiContext, isErr } from '@/modules/ai/access';
import { getAnalyzerFor } from '@/modules/ai/registry';

// Activación MANUAL del médico, con consentimiento informado del paciente registrado (y audio sólo si fue consentido por separado).
export async function POST(req: Request, { params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const c = await aiContext(req, eid); if (isErr(c)) return c;
  const b = z.object({ patientConsent: z.literal(true), audioConsent: z.boolean().default(false) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse('Se requiere el consentimiento informado del paciente para activar HI DOC! AI', { status: 428 });
  const pu = c.enc.patient.userId;
  const consent = await db.consent.create({ data: { userId: pu, type: 'AI_ASSIST', version: '2026-01', granted: true, encounterId: eid, recordedBy: c.uid } });
  if (b.data.audioConsent) await db.consent.create({ data: { userId: pu, type: 'AUDIO_PROCESSING', version: '2026-01', granted: true, encounterId: eid, recordedBy: c.uid } });
  const { analyzer: engine } = await getAnalyzerFor(c.doctor.id);
  const data = { endedAt: null, patientConsentId: consent.id, audioConsent: b.data.audioConsent, engine: engine.id };
  await db.aiSession.upsert({ where: { encounterId: eid }, create: { doctorId: c.doctor.id, encounterId: eid, ...data }, update: data });
  await audit(c.uid, 'AI_ACTIVATE', 'Encounter', eid, { audio: b.data.audioConsent, engine: engine.id });
  return NextResponse.json({ ok: true, engine: engine.label });
}
