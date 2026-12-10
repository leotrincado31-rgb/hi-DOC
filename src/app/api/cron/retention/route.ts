import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { runRetention } from '@/modules/ops/retention';
// Diario: GET con Authorization: Bearer $CRON_SECRET. Sólo purga datos no clínicos (ver docs/07-LEGAL.md).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? ''; const given = (req.headers.get('authorization') ?? '').replace('Bearer ', '');
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return new NextResponse('No autorizado', { status: 401 });
  return NextResponse.json(await runRetention());
}
