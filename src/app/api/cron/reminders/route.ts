import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { sendReminders } from '@/modules/agenda/reminders';
export const maxDuration = 60;
// En Vercel lo llama vercel.json una vez por día. En otros servidores, cada hora: curl -H "Authorization: Bearer $CRON_SECRET" https://.../api/cron/reminders
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? '';
  const given = (req.headers.get('authorization') ?? '').replace('Bearer ', '');
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return new NextResponse('No autorizado', { status: 401 });
  return NextResponse.json({ processed: await sendReminders() });
}
