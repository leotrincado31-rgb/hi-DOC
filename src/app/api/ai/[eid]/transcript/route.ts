import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { encryptField } from '@/lib/crypto';
import { aiContext, isErr } from '@/modules/ai/access';
export async function POST(req: Request, { params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const c = await aiContext(req, eid, { needSession: true }); if (isErr(c)) return c;
  const b = z.object({ text: z.string().max(40_000) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse('Texto inválido', { status: 400 });
  await db.aiSession.update({ where: { encounterId: eid }, data: { transcriptEnc: encryptField(b.data.text) } });
  return NextResponse.json({ ok: true });
}
