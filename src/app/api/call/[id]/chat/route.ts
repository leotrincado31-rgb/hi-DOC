import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { callContext, isErr } from '@/modules/telemed/access';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await callContext(req, id); if (isErr(c)) return c;
  if (!c.appt.callStartedAt || c.appt.callEndedAt) return new NextResponse('Chat no disponible', { status: 409 });
  if (!rateLimit(`chat:${c.uid}`, 60, 60_000)) return new NextResponse('Demasiados mensajes', { status: 429 });
  const p = z.object({ body: z.string().trim().min(1).max(1000) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return new NextResponse('Mensaje inválido', { status: 400 });
  await db.chatMessage.create({ data: { appointmentId: id, senderRole: c.role, body: p.data.body } });
  return NextResponse.json({ ok: true });
}
