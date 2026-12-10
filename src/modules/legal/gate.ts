import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { LEGAL_VERSION } from './documents';
import type { ConsentType } from '@prisma/client';

export const REQUIRED: Record<string, ConsentType[]> = { PATIENT: ['TERMS', 'HEALTH_DATA'], DOCTOR: ['DOCTOR_CONTRACT', 'DOCTOR_DECLARATION'], CLINIC_ADMIN: ['DOCTOR_CONTRACT', 'DOCTOR_DECLARATION'] };

export async function hasAcceptedCurrent(userId: string, role: string) {
  const need = REQUIRED[role]; if (!need) return true;
  const rows = await db.consent.findMany({ where: { userId, type: { in: need }, version: LEGAL_VERSION, granted: true }, select: { type: true } });
  return need.every((t) => rows.some((r) => r.type === t));
}
/** Si los textos legales cambiaron desde la última aceptación, hay que aceptarlos de nuevo antes de seguir. */
export async function ensureTermsAccepted(userId: string, role: string) {
  if (!(await hasAcceptedCurrent(userId, role))) redirect('/legal/aceptar');
}
