import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { callContext, isErr, iceServers, inWindow } from '@/modules/telemed/access';

// Polling único: estado de sala + señales del otro participante + chat, desde los cursores recibidos.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await callContext(req, id); if (isErr(c)) return c;
  const u = new URL(req.url); const sig = Number(u.searchParams.get('sig') ?? 0) || 0, chat = Number(u.searchParams.get('chat') ?? 0) || 0;
  const other = c.role === 'DOCTOR' ? 'PATIENT' : 'DOCTOR';
  const [a, signals, messages] = await Promise.all([
    db.appointment.findUniqueOrThrow({ where: { id }, select: { patientJoinedAt: true, callStartedAt: true, callEndedAt: true, startsAt: true, endsAt: true, callAi: true } }),
    db.callSignal.findMany({ where: { appointmentId: id, fromRole: other, seq: { gt: sig } }, orderBy: { seq: 'asc' }, take: 100 }),
    db.chatMessage.findMany({ where: { appointmentId: id, seq: { gt: chat } }, orderBy: { seq: 'asc' }, take: 100 }),
  ]);
  return NextResponse.json({
    waiting: !!a.patientJoinedAt && !a.callStartedAt, admitted: !!a.callStartedAt, ended: !!a.callEndedAt, patientJoined: !!a.patientJoinedAt, inWindow: inWindow(a),
    startedAt: a.callStartedAt, ai: a.callAi, iceServers: iceServers(),
    signals: signals.map((s) => ({ seq: s.seq, kind: s.kind, payload: s.payload })),
    messages: messages.map((m) => ({ seq: m.seq, from: m.senderRole, body: m.body, at: m.createdAt })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}
