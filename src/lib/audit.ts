import { db } from './db';
import { headers } from 'next/headers';
import type { Prisma } from '@prisma/client';

/** Registro de auditoría append-only. Nunca guardar contenido clínico en `meta`. */
export async function audit(userId: string | null, action: string, entity?: string, entityId?: string, meta?: Prisma.InputJsonValue) {
  let ip: string | null = null;
  try { ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? null; } catch {}
  await db.auditLog.create({ data: { userId, action, entity, entityId, ip, meta } });
}
