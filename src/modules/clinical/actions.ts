'use server';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { audit } from '@/lib/audit';
import { encryptField } from '@/lib/crypto';
import { storage, ALLOWED_MIME, MAX_UPLOAD_BYTES } from '@/lib/storage';
import { canAccessPatient, currentDoctor } from './access';
import { hasSummaryConsent, setSummaryConsent } from '@/modules/ai/summary-data';
import { limitsFor } from '@/modules/billing/limits';
import type { ActionState } from '@/modules/agenda/actions';

const enc = z.object({
  encounterId: z.string(), usedAi: z.string().optional(),
  reason: z.string().max(2000).default(''), presentIllness: z.string().max(8000).default(''), history: z.string().max(8000).default(''),
  exam: z.string().max(8000).default(''), impression: z.string().max(4000).default(''), plan: z.string().max(8000).default(''),
  diagnoses: z.string().max(1000).default(''),
});

/** Crea la consulta como BORRADOR (necesario para que HI DOC! AI y los documentos se asocien a ella) y abre el editor. */
export async function startEncounter(fd: FormData) {
  const { session, doctor } = await currentDoctor();
  const patientId = String(fd.get('patientId')); const appointmentId = String(fd.get('appointmentId') ?? '') || null;
  if (!(await canAccessPatient(doctor.id, patientId))) redirect('/doctor/pacientes');
  const open = await db.encounter.findFirst({ where: { doctorId: doctor.id, patientId, status: 'DRAFT', ...(appointmentId ? { appointmentId } : {}) }, orderBy: { startedAt: 'desc' } });
  const e = open ?? await db.encounter.create({ data: { patientId, doctorId: doctor.id, appointmentId } });
  await audit(session.uid, open ? 'HC_RESUME' : 'HC_START', 'Encounter', e.id);
  redirect(`/doctor/pacientes/${patientId}/consulta/${e.id}`);
}

export async function saveEncounter(_: ActionState, fd: FormData): Promise<ActionState> {
  const { session, doctor } = await currentDoctor();
  const p = enc.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: 'Datos inválidos' };
  const cur = await db.encounter.findUnique({ where: { id: p.data.encounterId } });
  if (!cur || cur.doctorId !== doctor.id) return { error: 'Consulta no encontrada' };
  if (cur.status === 'SIGNED') return { error: 'La consulta ya fue firmada y no puede modificarse.' };
  if (!(await canAccessPatient(doctor.id, cur.patientId))) return { error: 'No tenés autorización de este paciente para acceder a su historia clínica.' };
  const sign = fd.get('intent') === 'sign';
  if (sign && !p.data.reason.trim()) return { error: 'El motivo de consulta es obligatorio para firmar.' };
  await db.$transaction([
    db.diagnosis.deleteMany({ where: { encounterId: cur.id } }),
    db.encounter.update({ where: { id: cur.id }, data: {
      reasonEnc: encryptField(p.data.reason), presentIllnessEnc: encryptField(p.data.presentIllness), historyEnc: encryptField(p.data.history),
      examEnc: encryptField(p.data.exam), impressionEnc: encryptField(p.data.impression), planEnc: encryptField(p.data.plan),
      status: sign ? 'SIGNED' : 'DRAFT', signedAt: sign ? new Date() : null, createdByAi: p.data.usedAi === '1' || cur.createdByAi,
      diagnoses: { create: p.data.diagnoses.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 20).map((label) => ({ label })) } } }),
    // Minimización de datos: al firmar se elimina la transcripción de trabajo de la IA
    ...(sign ? [db.aiSession.updateMany({ where: { encounterId: cur.id }, data: { transcriptEnc: null, endedAt: new Date() } })] : []),
  ]);
  if (cur.appointmentId && sign) await db.appointment.updateMany({ where: { id: cur.appointmentId, doctorId: doctor.id }, data: { status: 'COMPLETED' } });
  await audit(session.uid, sign ? 'HC_SIGN' : 'HC_WRITE', 'Encounter', cur.id);
  revalidatePath(`/doctor/pacientes/${cur.patientId}`);
  if (sign) redirect(`/doctor/pacientes/${cur.patientId}`);
  return { ok: 'Borrador guardado' };
}

export async function uploadDocument(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole('DOCTOR', 'PATIENT');
  const file = fd.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: 'Elegí un archivo' };
  if (file.size > MAX_UPLOAD_BYTES) return { error: 'El archivo supera los 15 MB' };
  const ext = ALLOWED_MIME[file.type];
  if (!ext) return { error: 'Formato no permitido (PDF, JPG, PNG, WEBP, HEIC)' };
  const buf = Buffer.from(await file.arrayBuffer());
  // Verificación de firma real del archivo (no confiar sólo en el MIME declarado)
  const magicOk = (ext === 'pdf' && buf.subarray(0, 4).toString() === '%PDF') || (ext === 'jpg' && buf[0] === 0xff && buf[1] === 0xd8)
    || (ext === 'png' && buf[0] === 0x89 && buf.subarray(1, 4).toString() === 'PNG') || (ext === 'webp' && buf.subarray(8, 12).toString() === 'WEBP') || ext === 'heic';
  if (!magicOk) return { error: 'El contenido del archivo no coincide con su formato' };
  const title = String(fd.get('title') ?? '').trim().slice(0, 120) || file.name.slice(0, 120);
  const category = z.enum(['LAB', 'IMAGING', 'REPORT', 'PRESCRIPTION', 'CERTIFICATE', 'PHOTO', 'OTHER']).catch('OTHER').parse(fd.get('category'));

  let patientId: string;
  if (s.role === 'PATIENT') {
    patientId = (await db.patient.findUniqueOrThrow({ where: { userId: s.uid } })).id;
  } else {
    patientId = String(fd.get('patientId'));
    const doc = await db.doctor.findUniqueOrThrow({ where: { userId: s.uid } });
    if (!(await canAccessPatient(doc.id, patientId))) return { error: 'Sin autorización del paciente' };
    const lim = await limitsFor(doc.id);
    const used = await db.medicalDocument.aggregate({ where: { uploadedBy: s.uid }, _sum: { sizeBytes: true } });
    if ((used._sum.sizeBytes ?? 0) + file.size > lim.storageMb * 1024 * 1024) return { error: 'Alcanzaste el límite de almacenamiento de tu plan. Pasate a Premium para ampliarlo.' };
  }
  const storageKey = await storage.put(buf, ext);
  const d = await db.medicalDocument.create({ data: { patientId, uploadedBy: s.uid, category, title, storageKey, mimeType: file.type, sizeBytes: file.size, ocrStatus: 'UNAVAILABLE' } });
  await audit(s.uid, 'DOC_UPLOAD', 'MedicalDocument', d.id);
  revalidatePath('/paciente/documentos'); revalidatePath(`/doctor/pacientes/${patientId}`);
  return { ok: 'Documento guardado' };
}

export async function revokeAccess(fd: FormData) {
  const s = await requireRole('PATIENT');
  const patient = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  await db.patientAccessGrant.updateMany({ where: { patientId: patient.id, doctorId: String(fd.get('doctorId')) }, data: { revokedAt: new Date() } });
  await audit(s.uid, 'ACCESS_REVOKE', 'PatientAccessGrant', String(fd.get('doctorId')));
  revalidatePath('/paciente/privacidad');
}
/** El paciente retira el permiso para que ese médico resuma su historia con IA externa. */
export async function revokeAiSummary(fd: FormData) {
  const s = await requireRole('PATIENT');
  const doctorUserId = String(fd.get('doctorUserId'));
  if (await hasSummaryConsent(s.uid, doctorUserId)) { await setSummaryConsent(s.uid, doctorUserId, false); await audit(s.uid, 'AI_SUMMARY_REVOKE', 'User', doctorUserId); }
  revalidatePath('/paciente/privacidad');
}
export async function grantAccess(fd: FormData) {
  const s = await requireRole('PATIENT');
  const patient = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  const doctorId = String(fd.get('doctorId'));
  await db.patientAccessGrant.update({ where: { patientId_doctorId: { patientId: patient.id, doctorId } }, data: { revokedAt: null } });
  await audit(s.uid, 'ACCESS_GRANT', 'PatientAccessGrant', doctorId);
  revalidatePath('/paciente/privacidad');
}
