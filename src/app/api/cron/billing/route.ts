import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { purgeRateBuckets } from '@/lib/rate-limit-db';
import { downgradeExpired } from '@/modules/billing/service';
// Invocar cada hora: persiste los vencimientos (la lectura de límites ya los respeta sin esto).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? ''; const given = (req.headers.get('authorization') ?? '').replace('Bearer ', '');
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return new NextResponse('No autorizado', { status: 401 });
  const downgraded = await downgradeExpired(); await purgeRateBuckets(); // limpieza de contadores vencidos
  return NextResponse.json({ downgraded });
}
