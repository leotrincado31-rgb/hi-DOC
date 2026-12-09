import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { callContext, isErr } from '@/modules/telemed/access';

const body = z.object({ kind: z.enum(['hello', 'offer', 'answer', 'ice']), payload: z.string().max(20_000) });
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await callContext(req, id); if (isErr(c)) return c;
  if (c.appt.callEndedAt) return new NextResponse('La consulta finalizó', { status: 409 });
  if (c.role === 'PATIENT' && !c.appt.callStartedAt) return new NextResponse('Esperá a ser admitido', { status: 409 });
  if (!rateLimit(`sig:${c.uid}`, 600, 60_000)) return new NextResponse('Demasiadas solicitudes', { status: 429 });
  const p = body.safeParse(await req.json().catch(() => null)); if (!p.success) return new NextResponse('Datos inválidos', { status: 400 });
  await db.callSignal.create({ data: { appointmentId: id, fromRole: c.role, kind: p.data.kind, payload: p.data.payload } });
  return NextResponse.json({ ok: true });
}
