import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';

/** Devuelve el médico de la sesión. */
export async function currentDoctor() {
  const s = await requireRole('DOCTOR');
  const doctor = await db.doctor.findUniqueOrThrow({ where: { userId: s.uid }, include: { user: true, subscription: { include: { plan: true } } } });
  return { session: s, doctor };
}
/**
 * Un médico sólo accede a la HC de pacientes con quienes tiene relación asistencial
 * (grant activo del paciente). Regla: "la información clínica no se comparte entre profesionales sin autorización".
 */
export async function canAccessPatient(doctorId: string, patientId: string) {
  const g = await db.patientAccessGrant.findUnique({ where: { patientId_doctorId: { patientId, doctorId } } });
  return !!g && !g.revokedAt;
}
