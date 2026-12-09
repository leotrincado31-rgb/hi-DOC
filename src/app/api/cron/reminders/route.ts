import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { db } from '@/lib/db';
import { notifyAppointment } from '@/modules/agenda/notify';
// Invocar cada hora desde un cron externo: curl -H "Authorization: Bearer $CRON_SECRET" https://.../api/cron/reminders
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? '';
  const given = (req.headers.get('authorization') ?? '').replace('Bearer ', '');
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return new NextResponse('No autorizado', { status: 401 });
  const from = new Date(Date.now() + 20 * 3600_000), to = new Date(Date.now() + 28 * 3600_000);
  const list = await db.appointment.findMany({ where: { startsAt: { gte: from, lt: to }, status: { in: ['SCHEDULED', 'CONFIRMED'] } }, select: { id: true } });
  for (const a of list) await notifyAppointment(a.id, 'APPT_REMINDER');
  return NextResponse.json({ processed: list.length });
}
