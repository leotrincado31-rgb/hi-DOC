'use server';
import { TOO_BIG } from '@/lib/upload-limit';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { audit } from '@/lib/audit';
import { storage, ALLOWED_MIME, MAX_UPLOAD_BYTES } from '@/lib/storage';
import type { ActionState } from '@/modules/agenda/actions';

const prof = z.object({
  bio: z.string().max(1500).optional(), fee: z.coerce.number().int().min(0).max(10_000_000).optional().or(z.literal('').transform(() => undefined)),
  slot: z.coerce.number().int().refine((n) => [15, 20, 30, 45, 60].includes(n)), modality: z.enum(['BOTH', 'IN_PERSON', 'VIRTUAL']),
  university: z.string().max(120).optional(), address: z.string().max(160).optional(), city: z.string().max(80).optional(),
  lat: z.coerce.number().min(-90).max(90).optional().or(z.literal('').transform(() => undefined)), lng: z.coerce.number().min(-180).max(180).optional().or(z.literal('').transform(() => undefined)),
});
export async function updateProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole('DOCTOR');
  const p = prof.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: 'Revisá los datos ingresados' };
  const d = p.data;
  const doc = await db.doctor.findUniqueOrThrow({ where: { userId: s.uid } });
  await db.doctor.update({ where: { id: doc.id }, data: { bio: d.bio, consultationFee: d.fee, slotMinutes: d.slot, modality: d.modality, university: d.university } });
  if (d.address && d.city && d.lat != null && d.lng != null) {
    const loc = await db.location.findFirst({ where: { doctorId: doc.id } });
    const data = { address: d.address, city: d.city, lat: d.lat, lng: d.lng };
    if (loc) await db.location.update({ where: { id: loc.id }, data }); else await db.location.create({ data: { ...data, doctorId: doc.id, name: 'Consultorio' } });
  }
  await audit(s.uid, 'DOCTOR_PROFILE_UPDATE', 'Doctor', doc.id);
  revalidatePath('/doctor/perfil');
  return { ok: 'Perfil actualizado' };
}

export async function uploadCredential(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireRole('DOCTOR');
  const f = fd.get('file'); const label = String(fd.get('label') ?? '').trim().slice(0, 100);
  if (!(f instanceof File) || !f.size || !label) return { error: 'Completá la descripción y elegí un archivo' };
  const ext = ALLOWED_MIME[f.type];
  if (!ext || f.size > MAX_UPLOAD_BYTES) return { error: ext ? TOO_BIG : 'Formato no permitido (PDF, JPG, PNG, WEBP, HEIC)' };
  const doc = await db.doctor.findUniqueOrThrow({ where: { userId: s.uid } });
  const key = await storage.put(Buffer.from(await f.arrayBuffer()), ext);
  await db.doctorCredential.create({ data: { doctorId: doc.id, label, storageKey: key, mimeType: f.type } });
  if (doc.verification === 'UNVERIFIED' || doc.verification === 'REJECTED') await db.doctor.update({ where: { id: doc.id }, data: { verification: 'PENDING' } });
  await audit(s.uid, 'CREDENTIAL_UPLOAD', 'Doctor', doc.id);
  revalidatePath('/doctor/perfil');
  return { ok: 'Documentación enviada. Te avisaremos cuando sea revisada.' };
}
