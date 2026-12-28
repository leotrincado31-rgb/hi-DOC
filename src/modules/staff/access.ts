import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { currentDoctor } from '@/modules/clinical/access';

/**
 * Quien puede manejar la agenda de un profesional: él mismo o su secretaría.
 * La secretaría NUNCA pasa por `currentDoctor`, que es lo que exigen todas las pantallas y rutas clínicas.
 */
export type Staff = Awaited<ReturnType<typeof doctorStaff>> | Awaited<ReturnType<typeof secretaryStaff>>;

export async function doctorStaff() {
  const { session, doctor } = await currentDoctor();
  return { session, doctor, isDoctor: true as const, base: '/doctor', actor: { uid: session.uid, doctorId: doctor.id, secretary: false } };
}

/** Se consulta la base en cada pedido: quitar el acceso tiene efecto inmediato aunque la sesión siga abierta. */
export async function findSecretary(userId: string) {
  const s = await db.secretary.findUnique({ where: { userId }, include: { user: true, doctor: { include: { user: true } } } });
  return s && !s.revokedAt && s.user.active && s.doctor.user.active ? s : null;
}

export async function secretaryStaff() {
  const session = await requireRole('SECRETARY');
  const s = await findSecretary(session.uid);
  if (!s) redirect('/sin-acceso');
  if (!s.acceptedAt) redirect('/activar/compromiso');
  return { session, doctor: s.doctor, isDoctor: false as const, base: '/secretaria', actor: { uid: session.uid, doctorId: s.doctorId, secretary: true } };
}

/** Para las acciones compartidas. */
export async function currentStaff(): Promise<Staff> {
  const s = await requireRole('DOCTOR', 'SECRETARY');
  return s.role === 'DOCTOR' ? doctorStaff() : secretaryStaff();
}
