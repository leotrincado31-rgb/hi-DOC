import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { canAccessPatient } from '@/modules/clinical/access';

const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
export const patientInput = z.object({
  firstName: z.string().trim().min(2, 'Ingresá el nombre').max(60),
  lastName: z.string().trim().min(2, 'Ingresá el apellido').max(60),
  documentNumber: opt(20).transform((v) => v?.replace(/[\s.-]/g, '').toUpperCase() ?? null),
  birthDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Fecha de nacimiento inválida').optional().transform((v) => (v ? new Date(`${v}T12:00:00Z`) : null)),
  phone: opt(30),
  email: z.union([z.literal(''), z.string().trim().toLowerCase().email('Email inválido').max(120)]).optional().transform((v) => v || null),
  insuranceName: opt(80),
  insuranceNumber: opt(40),
});
export type PatientInput = z.input<typeof patientInput>;
type Result = { ok: true; patientId: string } | { ok: false; error: string; patientId?: string };
type Actor = { uid: string; doctorId: string };

/**
 * Alta de un paciente por el profesional. NO crea un acceso: el email interno no existe y la clave no es válida,
 * así que nadie puede iniciar sesión con esta ficha. El email real sólo se usa para avisos.
 * No se busca ni se vincula ninguna cuenta existente: eso saltearía la autorización del paciente.
 */
export async function createPatient(a: Actor, raw: unknown): Promise<Result> {
  const p = patientInput.safeParse(raw);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  const dup = await findDuplicate(a.doctorId, d);
  if (dup) return { ok: false, error: 'Ya tenés un paciente con ese documento, o con el mismo nombre y fecha de nacimiento.', patientId: dup };
  const user = await db.user.create({ data: {
    email: `sin-cuenta-${randomUUID()}@pacientes.invalid`, passwordHash: '!', role: 'PATIENT', firstName: d.firstName, lastName: d.lastName, phone: d.phone,
    patient: { create: { createdByDoctorId: a.doctorId, contactEmail: d.email, documentNumber: d.documentNumber, birthDate: d.birthDate,
      insuranceName: d.insuranceName, insuranceNumber: d.insuranceNumber, accessGrants: { create: { doctorId: a.doctorId } } } },
  }, include: { patient: true } });
  await audit(a.uid, 'PATIENT_CREATE', 'Patient', user.patient!.id);
  return { ok: true, patientId: user.patient!.id };
}

/** Corrige los datos de una ficha sin cuenta. Sólo el profesional que la cargó. */
export async function updatePatient(a: Actor, patientId: string, raw: unknown): Promise<Result> {
  const cur = await db.patient.findUnique({ where: { id: patientId } });
  if (!cur || cur.createdByDoctorId !== a.doctorId || !(await canAccessPatient(a.doctorId, patientId))) return { ok: false, error: 'No podés editar los datos de este paciente.' };
  const p = patientInput.safeParse(raw);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  const dup = await findDuplicate(a.doctorId, d, patientId);
  if (dup) return { ok: false, error: 'Otro paciente tuyo ya tiene esos datos.', patientId: dup };
  await db.patient.update({ where: { id: patientId }, data: { contactEmail: d.email, documentNumber: d.documentNumber, birthDate: d.birthDate, insuranceName: d.insuranceName,
    insuranceNumber: d.insuranceNumber, user: { update: { firstName: d.firstName, lastName: d.lastName, phone: d.phone } } } });
  await audit(a.uid, 'PATIENT_UPDATE', 'Patient', patientId);
  return { ok: true, patientId };
}

/** Sólo entre los pacientes que ya atiende este profesional. */
async function findDuplicate(doctorId: string, d: z.output<typeof patientInput>, exceptId?: string) {
  const or = [
    ...(d.documentNumber ? [{ documentNumber: d.documentNumber }] : []),
    ...(d.birthDate ? [{ birthDate: d.birthDate, user: { firstName: { equals: d.firstName, mode: 'insensitive' as const }, lastName: { equals: d.lastName, mode: 'insensitive' as const } } }] : []),
  ];
  if (!or.length) return null;
  const x = await db.patient.findFirst({ where: { id: exceptId ? { not: exceptId } : undefined, OR: or, accessGrants: { some: { doctorId, revokedAt: null } } }, select: { id: true } });
  return x?.id ?? null;
}
