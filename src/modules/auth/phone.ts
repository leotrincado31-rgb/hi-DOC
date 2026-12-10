import { z } from 'zod';
/** Teléfono: se acepta +, espacios, guiones y paréntesis; se guarda normalizado (sólo + y dígitos), 8 a 15 dígitos. */
export const phoneSchema = z.string().trim().transform((s) => s.replace(/[\s\-().]/g, ''))
  .refine((s) => /^\+?\d{8,15}$/.test(s), { message: 'Ingresá un teléfono válido (con código de área)' });
