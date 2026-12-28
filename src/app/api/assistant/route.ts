import { NextResponse } from 'next/server';
import { z } from 'zod';
import { rateLimit } from '@/lib/rate-limit';
import { doctorAiContext } from '@/modules/ai/doctor-context';
import { getLLMFor } from '@/modules/ai/registry';
import { trackUsage } from '@/modules/ai/usage';
import { handle, pendingSchema } from '@/modules/assistant/engine';

// Interpreta un pedido y responde o PROPONE. No modifica nada (ver /confirm).
export async function POST(req: Request) {
  const c = await doctorAiContext(req); if (c instanceof NextResponse) return c;
  if (!rateLimit(`asst:${c.uid}`, 40, 60_000)) return new NextResponse('Demasiadas solicitudes', { status: 429 });
  const b = z.object({ text: z.string().trim().min(1).max(600).optional(), pending: pendingSchema.optional() }).refine((x) => x.text || x.pending).safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse('Pedido inválido', { status: 400 });
  try {
    return NextResponse.json(await handle({ uid: c.uid, doctorId: c.doctor.id, doctorName: `Dr/a. ${c.doctor.user.firstName} ${c.doctor.user.lastName}` }, b.data, { llm: await getLLMFor(c.doctor.id), onUsage: (u) => trackUsage(c.doctor.id, u) }));
  } catch (e) { console.error('assistant', e instanceof Error ? e.message : e); return new NextResponse('No pude procesar el pedido. Probá de nuevo o usá la Agenda.', { status: 502 }); }
}
