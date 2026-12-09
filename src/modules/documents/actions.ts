'use server';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { canAccessPatient, currentDoctor } from '@/modules/clinical/access';
import type { ActionState } from '@/modules/agenda/actions';

const schema = z.object({
  patientId: z.string(), type: z.enum(['CERTIFICATE', 'REST_CERTIFICATE', 'ATTENDANCE', 'STUDY_ORDER', 'REFERRAL', 'REPORT', 'PRESCRIPTION']),
  diagnosis: z.string().max(300).optional(), text: z.string().trim().min(3, 'Escribí el contenido del documento').max(4000),
  days: z.coerce.number().int().min(1).max(365).optional().or(z.literal('').transform(() => undefined)), referTo: z.string().max(200).optional(),
});
export async function generateDocument(_: ActionState, fd: FormData): Promise<ActionState> {
  const { session, doctor } = await currentDoctor();
  const p = schema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0].message };
  if (!(await canAccessPatient(doctor.id, p.data.patientId))) return { error: 'Sin autorización del paciente' };
  if (p.data.type === 'REST_CERTIFICATE' && !p.data.days) return { error: 'Indicá los días de reposo' };
  const verifyCode = randomBytes(6).toString('hex').toUpperCase();
  const g = await db.generatedDocument.create({ data: { doctorId: doctor.id, patientId: p.data.patientId, type: p.data.type, verifyCode, bodyJson: JSON.stringify({ diagnosis: p.data.diagnosis, text: p.data.text, days: p.data.days, referTo: p.data.referTo }) } });
  await audit(session.uid, 'DOC_GENERATE', 'GeneratedDocument', g.id);
  revalidatePath(`/doctor/pacientes/${p.data.patientId}`);
  return { ok: `Documento emitido (código ${verifyCode}).` };
}
