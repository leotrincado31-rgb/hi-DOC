import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';
import { limitsFor } from '@/modules/billing/limits';

/** Médico con sesión, plan con IA y Origin válido (anti-CSRF). Para funciones de IA que no dependen de una consulta abierta. */
export async function doctorAiContext(req: Request) {
  const o = req.headers.get('origin');
  if (!o || new URL(o).host !== req.headers.get('host')) return new NextResponse('Origen no permitido', { status: 403 });
  const s = await getSession();
  if (!s || s.role !== 'DOCTOR') return new NextResponse('No autorizado', { status: 401 });
  const doctor = await db.doctor.findUnique({ where: { userId: s.uid }, include: { user: true } });
  if (!doctor) return new NextResponse('No encontrado', { status: 404 });
  const limits = await limitsFor(doctor.id);
  if (!limits.aiEnabled) return new NextResponse('Esta función requiere el plan Premium', { status: 402 });
  return { uid: s.uid, doctor, limits };
}
