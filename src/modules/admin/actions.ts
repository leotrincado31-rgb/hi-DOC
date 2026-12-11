'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { audit } from '@/lib/audit';

export async function reviewDoctor(fd: FormData) {
  const s = await requireRole('ADMIN');
  const id = String(fd.get('id')); const approve = fd.get('decision') === 'approve';
  await db.doctor.update({ where: { id }, data: { verification: approve ? 'VERIFIED' : 'REJECTED', verifiedAt: approve ? new Date() : null } });
  await db.doctorCredential.updateMany({ where: { doctorId: id }, data: { reviewed: true } });
  await audit(s.uid, approve ? 'ADMIN_VERIFY_APPROVE' : 'ADMIN_VERIFY_REJECT', 'Doctor', id);
  revalidatePath('/admin');
}
const planSchema = z.object({ id: z.string(), priceMonthly: z.coerce.number().int().min(0), storageMb: z.coerce.number().int().min(0), videoMinutesMonthly: z.coerce.number().int().min(0), maxDocsPerMonth: z.coerce.number().int().min(0), aiTokensMonthly: z.coerce.number().int().min(0).default(0), aiEnabled: z.string().optional() });
export async function updatePlan(fd: FormData) {
  const s = await requireRole('ADMIN');
  const p = planSchema.parse(Object.fromEntries(fd));
  const cur = await db.plan.findUniqueOrThrow({ where: { id: p.id } });
  await db.plan.update({ where: { id: p.id }, data: { priceMonthly: p.priceMonthly, limits: { ...(cur.limits as object), storageMb: p.storageMb, videoMinutesMonthly: p.videoMinutesMonthly, maxDocsPerMonth: p.maxDocsPerMonth, aiTokensMonthly: p.aiTokensMonthly, aiEnabled: p.aiEnabled === 'on' } } });
  await audit(s.uid, 'ADMIN_PLAN_UPDATE', 'Plan', p.id);
  revalidatePath('/admin/planes'); revalidatePath('/precios');
}
export async function moderateReview(fd: FormData) {
  const s = await requireRole('ADMIN', 'SUPPORT');
  const status = z.enum(['PUBLISHED', 'REJECTED']).parse(fd.get('status'));
  await db.review.update({ where: { id: String(fd.get('id')) }, data: { status } });
  await audit(s.uid, 'ADMIN_REVIEW_MODERATE', 'Review', String(fd.get('id')));
  revalidatePath('/admin/opiniones');
}

/** Piloto sin proveedor de email: el admin confirma el email a mano (queda auditado). */
export async function confirmEmailManually(fd: FormData) {
  const s = await requireRole('ADMIN');
  const id = String(fd.get('id'));
  await db.user.update({ where: { id }, data: { emailVerified: true } });
  await audit(s.uid, 'ADMIN_EMAIL_CONFIRM_MANUAL', 'User', id);
  revalidatePath('/admin/usuarios');
}
