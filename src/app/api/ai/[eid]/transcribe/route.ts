import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { aiContext, isErr } from '@/modules/ai/access';
import { getSTT } from '@/modules/ai/provider';
import { ProviderNotConfigured } from '@/modules/ai/provider';

// Transcripción de audio: requiere consentimiento de audio registrado. El audio NO se guarda: se envía al proveedor y se descarta.
export async function POST(req: Request, { params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const c = await aiContext(req, eid, { needSession: true }); if (isErr(c)) return c;
  if (!c.enc.aiSession!.audioConsent) return new NextResponse('El paciente no consintió el procesamiento de audio', { status: 403 });
  if (!rateLimit(`stt:${c.uid}`, 30, 60_000)) return new NextResponse('Demasiadas solicitudes', { status: 429 });
  let stt;
  try { stt = getSTT(); } catch (e) {
    if (e instanceof ProviderNotConfigured) return NextResponse.json({ error: e.message, notConfigured: true }, { status: 501 });
    throw e;
  }
  const f = (await req.formData()).get('audio');
  if (!(f instanceof File) || !f.size || f.size > 8 * 1024 * 1024) return new NextResponse('Audio inválido', { status: 400 });
  const out = await stt.transcribe(Buffer.from(await f.arrayBuffer()), f.type || 'audio/webm', 'es');
  return NextResponse.json({ text: out.text });
}
