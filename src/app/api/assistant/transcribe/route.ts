import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { doctorAiContext } from '@/modules/ai/doctor-context';
import { ProviderNotConfigured } from '@/modules/ai/provider';
import { getSTTFor } from '@/modules/ai/registry';

// Dictado del PROFESIONAL al asistente. El audio se envía a su proveedor y se descarta.
export async function POST(req: Request) {
  const c = await doctorAiContext(req); if (c instanceof NextResponse) return c;
  if (!rateLimit(`stt:${c.uid}`, 30, 60_000)) return new NextResponse('Demasiadas solicitudes', { status: 429 });
  const f = (await req.formData().catch(() => null))?.get('audio');
  if (!(f instanceof File) || !f.size || f.size > 8 * 1024 * 1024) return new NextResponse('Audio inválido', { status: 400 });
  try { return NextResponse.json({ text: (await (await getSTTFor(c.doctor.id)).transcribe(Buffer.from(await f.arrayBuffer()), f.type || 'audio/webm', 'es')).text }); }
  catch (e) {
    if (e instanceof ProviderNotConfigured) return new NextResponse('Para dictar, conectá un servicio de transcripción en «IA y audio».', { status: 501 });
    return new NextResponse(e instanceof Error ? e.message : 'Error de transcripción', { status: 502 });
  }
}
