import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { limitsFor } from '@/modules/billing/limits';
import { callContext, isErr } from '@/modules/telemed/access';

const period = () => new Date().toISOString().slice(0, 7);
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await callContext(req, id); if (isErr(c)) return c;
  if (c.role !== 'DOCTOR') return new NextResponse('Sólo el profesional puede admitir', { status: 403 });
  if (c.appt.callEndedAt) return new NextResponse('La consulta finalizó', { status: 409 });
  // Límite mensual de videoconsulta según plan (configurable desde el panel admin)
  const [lim, used] = await Promise.all([limitsFor(c.appt.doctorId), db.usageCounter.findUnique({ where: { doctorId_metric_period: { doctorId: c.appt.doctorId, metric: 'video_minutes', period: period() } } })]);
  if (Number(used?.value ?? 0) >= lim.videoMinutesMonthly) return new NextResponse(`Alcanzaste el límite de ${lim.videoMinutesMonthly} min de videoconsulta de tu plan este mes`, { status: 402 });
  if (!c.appt.callStartedAt) await db.appointment.update({ where: { id }, data: { callStartedAt: new Date(), status: 'IN_PROGRESS' } });
  await audit(c.uid, 'CALL_START', 'Appointment', id);
  return NextResponse.json({ ok: true });
}
