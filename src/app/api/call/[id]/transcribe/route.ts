import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { limitsFor } from '@/modules/billing/limits';
import { getSTTFor } from '@/modules/ai/registry';
import { callContext, isErr } from '@/modules/telemed/access';
import { appendTranscript } from '@/modules/telemed/ai';

// Recibe un tramo de audio de UN participante (se sabe quién habla sin adivinar). El audio se transcribe y se descarta: nunca se guarda.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await callContext(req, id); if (isErr(c)) return c;
  if (c.role !== 'DOCTOR') return new NextResponse('Prohibido', { status: 403 });
  if (c.appt.callAi !== 'GRANTED') return new NextResponse('El paciente no autorizó la transcripción', { status: 403 });
  // Tolera los últimos tramos en vuelo al finalizar
  if (c.appt.callEndedAt && Date.now() - c.appt.callEndedAt.getTime() > 60_000) return new NextResponse('La videoconsulta finalizó', { status: 409 });
  if (!(await limitsFor(c.appt.doctorId)).aiEnabled) return new NextResponse('La transcripción requiere el plan Premium', { status: 402 });
  if (!rateLimit(`callstt:${c.uid}`, 40, 60_000)) return new NextResponse('Demasiadas solicitudes', { status: 429 });
  const fd = await req.formData().catch(() => null); const f = fd?.get('audio'), who = fd?.get('speaker');
  if (!(f instanceof File) || !f.size || f.size > 8 * 1024 * 1024 || (who !== 'DOCTOR' && who !== 'PATIENT')) return new NextResponse('Audio inválido', { status: 400 });
  try {
    const { text } = await (await getSTTFor(c.appt.doctorId)).transcribe(Buffer.from(await f.arrayBuffer()), f.type || 'audio/webm', 'es');
    if (!text) return NextResponse.json({ ok: true });
    const r = await appendTranscript(id, `${who === 'DOCTOR' ? 'Dr' : 'Paciente'}: ${text.replace(/\s+/g, ' ')}`);
    if (r === 'revoked') return new NextResponse('El paciente retiró el permiso', { status: 403 });
    if (r === 'full') return new NextResponse('Se alcanzó el largo máximo de la transcripción', { status: 413 });
    return NextResponse.json({ ok: true });
  } catch (e) { return new NextResponse(e instanceof Error ? e.message : 'Error de transcripción', { status: 502 }); }
}
