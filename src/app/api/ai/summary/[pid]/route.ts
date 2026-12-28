import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { rateLimit } from '@/lib/rate-limit';
import { canAccessPatient } from '@/modules/clinical/access';
import { doctorAiContext } from '@/modules/ai/doctor-context';
import { getLLMFor } from '@/modules/ai/registry';
import { llmSummary, rulesSummary } from '@/modules/ai/summary';
import { hasSummaryConsent, loadSummaryInput, setSummaryConsent } from '@/modules/ai/summary-data';
import { trackUsage } from '@/modules/ai/usage';

// Resumen de historia clínica. No se guarda: se muestra al profesional y se descarta.
export async function POST(req: Request, { params }: { params: Promise<{ pid: string }> }) {
  const { pid } = await params;
  const c = await doctorAiContext(req); if (c instanceof NextResponse) return c;
  if (!(await canAccessPatient(c.doctor.id, pid))) return new NextResponse('Sin autorización del paciente', { status: 403 });
  if (!rateLimit(`sum:${c.uid}`, 10, 60_000)) return new NextResponse('Demasiadas solicitudes', { status: 429 });
  const b = z.object({ period: z.enum(['last', 'year', 'all']), consent: z.literal(true).optional() }).safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse('Período inválido', { status: 400 });
  const llm = await getLLMFor(c.doctor.id);
  const { userId } = await db.patient.findUniqueOrThrow({ where: { id: pid }, select: { userId: true } });
  // Con IA externa los datos salen de la plataforma: hace falta el consentimiento del paciente. El motor de reglas es local.
  if (llm && !(await hasSummaryConsent(userId, c.uid))) {
    if (!b.data.consent) return new NextResponse('Se requiere el consentimiento del paciente', { status: 428 });
    await setSummaryConsent(userId, c.uid, true);
  }
  const input = await loadSummaryInput(c.doctor.id, pid, b.data.period);
  if (!input.records.length) return new NextResponse('No hay consultas firmadas ni documentos en ese período', { status: 404 });
  try {
    const { usage, ...s } = llm ? await llmSummary(llm, input) : rulesSummary(input);
    if (usage) await trackUsage(c.doctor.id, usage);
    await audit(c.uid, 'AI_SUMMARY', 'Patient', pid, { engine: s.engine, period: b.data.period, records: s.recordCount });
    return NextResponse.json(s, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) { return new NextResponse(e instanceof Error ? e.message : 'Error de IA', { status: 502 }); }
}
