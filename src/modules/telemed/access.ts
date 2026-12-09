import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';

export const JOIN_BEFORE_MIN = 15, JOIN_AFTER_MIN = 60;
/** Ventana en la que se puede ingresar a la sala: 15' antes del inicio hasta 60' después del fin. */
export const inWindow = (a: { startsAt: Date; endsAt: Date }, now = new Date()) =>
  now.getTime() >= a.startsAt.getTime() - JOIN_BEFORE_MIN * 60_000 && now.getTime() <= a.endsAt.getTime() + JOIN_AFTER_MIN * 60_000;

export type CallCtx = { role: 'DOCTOR' | 'PATIENT'; uid: string; appt: NonNullable<Awaited<ReturnType<typeof load>>> };
const load = (id: string) => db.appointment.findUnique({ where: { id }, include: { doctor: true, patient: true } });

/** Autoriza a un participante legítimo del turno virtual. Verifica Origin (mitigación CSRF) en métodos no seguros. */
export async function callContext(req: Request, id: string): Promise<CallCtx | NextResponse> {
  if (req.method !== 'GET') {
    const o = req.headers.get('origin');
    if (!o || new URL(o).host !== req.headers.get('host')) return new NextResponse('Origen no permitido', { status: 403 });
  }
  const s = await getSession(); if (!s) return new NextResponse('No autorizado', { status: 401 });
  const appt = await load(id);
  if (!appt || appt.type !== 'VIRTUAL') return new NextResponse('No encontrado', { status: 404 });
  const role = s.role === 'DOCTOR' && appt.doctor.userId === s.uid ? 'DOCTOR' : s.role === 'PATIENT' && appt.patient.userId === s.uid ? 'PATIENT' : null;
  if (!role) return new NextResponse('Prohibido', { status: 403 });
  return { role, uid: s.uid, appt };
}
export const isErr = (c: CallCtx | NextResponse): c is NextResponse => c instanceof NextResponse;

export function iceServers() {
  const list: RTCIceServer[] = [{ urls: process.env.STUN_URL ?? 'stun:stun.l.google.com:19302' }];
  // TURN (necesario para redes corporativas/móviles estrictas): coturn propio o proveedor (Twilio/Cloudflare/Metered)
  if (process.env.TURN_URL) list.push({ urls: process.env.TURN_URL, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL });
  return list;
}
type RTCIceServer = { urls: string; username?: string; credential?: string };
