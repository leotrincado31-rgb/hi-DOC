import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { aiContext, isErr } from '@/modules/ai/access';
export async function POST(req: Request, { params }: { params: Promise<{ eid: string }> }) {
  const { eid } = await params;
  const c = await aiContext(req, eid, { needSession: true }); if (isErr(c)) return c;
  await db.aiSession.update({ where: { encounterId: eid }, data: { endedAt: new Date() } });
  await audit(c.uid, 'AI_DEACTIVATE', 'Encounter', eid);
  return NextResponse.json({ ok: true });
}
