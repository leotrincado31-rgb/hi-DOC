import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { callContext, isErr } from '@/modules/telemed/access';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await callContext(req, id); if (isErr(c)) return c;
  if (c.role !== 'DOCTOR') return new NextResponse('Sólo el profesional puede finalizar', { status: 403 });
  if (c.appt.callEndedAt) return NextResponse.json({ ok: true });
  const end = new Date(); const started = c.appt.callStartedAt ?? end;
  const sec = Math.max(0, Math.round((end.getTime() - started.getTime()) / 1000));
  await db.$transaction([
    db.appointment.update({ where: { id }, data: { callEndedAt: end, status: 'COMPLETED', reviewToken: c.appt.reviewToken ?? randomUUID() } }),
    db.callSignal.deleteMany({ where: { appointmentId: id } }), // la señalización es efímera
    db.usageCounter.upsert({ where: { doctorId_metric_period: { doctorId: c.appt.doctorId, metric: 'video_minutes', period: end.toISOString().slice(0, 7) } },
      create: { doctorId: c.appt.doctorId, metric: 'video_minutes', period: end.toISOString().slice(0, 7), value: Math.ceil(sec / 60) }, update: { value: { increment: Math.ceil(sec / 60) } } }),
  ]);
  await audit(c.uid, 'CALL_END', 'Appointment', id, { durationSec: sec });
  return NextResponse.json({ ok: true, durationSec: sec });
}
