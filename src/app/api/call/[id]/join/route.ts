import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { callContext, isErr, inWindow } from '@/modules/telemed/access';

// El paciente entra a la sala de espera (requiere consentimiento de telemedicina).
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await callContext(req, id); if (isErr(c)) return c;
  if (c.role !== 'PATIENT') return NextResponse.json({ ok: true });
  if (!inWindow(c.appt) || ['CANCELLED_BY_DOCTOR', 'CANCELLED_BY_PATIENT', 'NO_SHOW'].includes(c.appt.status)) return new NextResponse('Fuera de horario o turno cancelado', { status: 409 });
  const j = (await req.json().catch(() => ({}))) as { consent?: boolean };
  const has = await db.consent.findFirst({ where: { userId: c.uid, type: 'TELEMEDICINE', granted: true, appointmentId: id } });
  if (!has) {
    if (!j.consent) return new NextResponse('Se requiere consentimiento informado de telemedicina', { status: 428 });
    await db.consent.create({ data: { userId: c.uid, type: 'TELEMEDICINE', version: '2026-01', granted: true, appointmentId: id } });
  }
  if (!c.appt.patientJoinedAt) await db.appointment.update({ where: { id }, data: { patientJoinedAt: new Date() } });
  await audit(c.uid, 'CALL_WAITING_ROOM', 'Appointment', id);
  return NextResponse.json({ ok: true });
}
