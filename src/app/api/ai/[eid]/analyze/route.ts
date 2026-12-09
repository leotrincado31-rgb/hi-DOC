import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { decryptField } from '@/lib/crypto';
import { rateLimit } from '@/lib/rate-limit';
import { aiContext, isErr } from '@/modules/ai/access';
import { getAnalyzerFor } from '@/modules/ai/registry';
import { DEFAULT_AI_TOKENS } from '@/modules/billing/limits';

const period = () => new Date().toISOString().slice(0, 7);
export async function POST(req: Request, { params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const c = await aiContext(req, eid, { needSession: true }); if (isErr(c)) return c;
  if (!rateLimit(`ai:${c.uid}`, 20, 60_000)) return new NextResponse('Demasiadas solicitudes', { status: 429 });
  const b = z.object({ question: z.string().trim().max(500).optional() }).safeParse(await req.json().catch(() => ({})));
  if (!b.success) return new NextResponse('Pregunta inválida', { status: 400 });
  const { analyzer, byok } = await getAnalyzerFor(c.doctor.id);
  if (analyzer.id === 'llm' && !byok) { // tope mensual de consumo de IA según plan
    const cap = c.limits.aiTokensMonthly || DEFAULT_AI_TOKENS;
    const used = await db.usageCounter.findUnique({ where: { doctorId_metric_period: { doctorId: c.doctor.id, metric: 'ai_tokens', period: period() } } });
    if (Number(used?.value ?? 0) >= cap) return new NextResponse('Alcanzaste el límite mensual de uso de IA de tu plan', { status: 402 });
  }
  const sess = c.enc.aiSession!;
  const transcript = decryptField(sess.transcriptEnc);
  if (transcript.trim().length < 5 && !b.data.question) return new NextResponse('Escribí o dictá el contenido de la consulta primero', { status: 400 });
  const p = c.enc.patient;
  const age = p.birthDate ? Math.floor((Date.now() - p.birthDate.getTime()) / 31_557_600_000) : null;
  let result;
  try {
    result = await analyzer.analyze({ transcript, question: b.data.question, patient: { ageYears: age, sex: p.sex, allergies: p.allergies.map((a) => a.substance), medications: p.medications.map((m) => m.name) } }, [p.user.firstName, p.user.lastName]);
  } catch (e) { return new NextResponse(e instanceof Error ? e.message : 'Error de IA', { status: 502 }); }
  if (result.usage) {
    const u = result.usage;
    await db.aiUsage.create({ data: { doctorId: c.doctor.id, provider: u.provider, model: u.model, tokensIn: u.tokensIn, tokensOut: u.tokensOut } });
    await db.usageCounter.upsert({ where: { doctorId_metric_period: { doctorId: c.doctor.id, metric: 'ai_tokens', period: period() } },
      create: { doctorId: c.doctor.id, metric: 'ai_tokens', period: period(), value: u.tokensIn + u.tokensOut }, update: { value: { increment: u.tokensIn + u.tokensOut } } });
  }
  // Persistencia de sugerencias: se reemplazan las pendientes, se conserva lo ya decidido y no se re-propone lo rechazado
  const decided = await db.aiSuggestion.findMany({ where: { sessionId: sess.id, status: { in: ['ACCEPTED', 'REJECTED'] } } });
  const skip = new Set(decided.map((d) => d.kind + '|' + d.content));
  await db.aiSuggestion.deleteMany({ where: { sessionId: sess.id, status: 'PROPOSED' } });
  const fresh = result.suggestions.filter((s) => !skip.has(s.kind + '|' + s.content));
  const refText = (i?: number) => (i != null && result.references[i] ? `PMID ${result.references[i].pmid}` : null);
  await db.aiSuggestion.createMany({ data: fresh.map((s) => ({ sessionId: sess.id, kind: s.kind, content: s.content, rationale: s.rationale, evidenceLevel: s.evidenceLevel, sourceRef: refText(s.refIdx), origin: result.engine })) });
  await db.aiSession.update({ where: { id: sess.id }, data: { engine: result.engine } });
  await audit(c.uid, 'AI_ANALYZE', 'Encounter', eid, { engine: result.engine, suggestions: fresh.length });
  const all = await db.aiSuggestion.findMany({ where: { sessionId: sess.id }, orderBy: { createdAt: 'asc' } });
  return NextResponse.json({ engine: analyzer.label, engineId: result.engine, extracted: result.extracted, suggestions: all, references: result.references, safetyAlerts: result.safetyAlerts, answer: result.answer, limitations: result.limitations });
}
