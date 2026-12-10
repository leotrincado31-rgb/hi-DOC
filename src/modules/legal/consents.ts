import { db } from '@/lib/db';
import { DOCTOR_DECLARATIONS, LEGAL_VERSION } from './documents';
import type { ConsentType } from '@prisma/client';

/** Valida que estén tildadas TODAS las casillas del rol. Devuelve los tipos de consentimiento a registrar o un error. */
export function consentsFrom(role: string, fd: FormData): ConsentType[] | { error: string } {
  if (role === 'PATIENT') {
    if (fd.get('acceptTerms') !== 'on') return { error: 'Debés aceptar los Términos y la Política de Privacidad' };
    if (fd.get('acceptHealth') !== 'on') return { error: 'Debés dar tu consentimiento para el tratamiento de datos de salud' };
    return ['TERMS', 'HEALTH_DATA'];
  }
  if (fd.get('acceptContract') !== 'on') return { error: 'Debés aceptar el Contrato de uso para Profesionales' };
  if (DOCTOR_DECLARATIONS.some(([k]) => fd.get(`decl_${k}`) !== 'on')) return { error: 'Debés confirmar todas las declaraciones juradas' };
  return ['DOCTOR_CONTRACT', 'DOCTOR_DECLARATION'];
}
export async function recordConsents(userId: string, types: ConsentType[], ip: string | null) {
  await db.consent.createMany({ data: types.map((type) => ({ userId, type, version: LEGAL_VERSION, granted: true, ip })) });
}
