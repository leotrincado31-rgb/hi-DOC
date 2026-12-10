import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
// Healthcheck para balanceador/orquestador: no expone datos, sólo confirma que la app y la BD responden.
export async function GET() {
  try { await db.$queryRaw`SELECT 1`; return NextResponse.json({ status: 'ok' }); }
  catch { return NextResponse.json({ status: 'db_down' }, { status: 503 }); }
}
