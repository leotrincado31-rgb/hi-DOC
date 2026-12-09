import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { aiContext, isErr } from '@/modules/ai/access';
// El médico acepta o rechaza cada sugerencia. Aceptar NO ejecuta nada: sólo registra la decisión del profesional.
export async function POST(req: Request, { params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const c = await aiContext(req, eid, { needSession: true }); if (isErr(c)) return c;
  const b = z.object({ id: z.string(), status: z.enum(['ACCEPTED', 'REJECTED', 'PROPOSED']) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse('Datos inválidos', { status: 400 });
  const r = await db.aiSuggestion.updateMany({ where: { id: b.data.id, sessionId: c.enc.aiSession!.id }, data: { status: b.data.status } });
  if (!r.count) return new NextResponse('No encontrada', { status: 404 });
  await audit(c.uid, 'AI_SUGGESTION_' + b.data.status, 'AiSuggestion', b.data.id);
  return NextResponse.json({ ok: true });
}
