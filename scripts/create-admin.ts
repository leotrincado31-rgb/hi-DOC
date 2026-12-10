/**
 * Crea (o promueve) el primer administrador SIN usar el seed demo.
 *   ADMIN_EMAIL=tu@mail.com ADMIN_PASSWORD='...' DATABASE_URL=... npx tsx scripts/create-admin.ts
 * La contraseña: mín. 12 caracteres. Luego ingresá y activá la verificación en dos pasos (obligatoria para admin en producción).
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const db = new PrismaClient();
(async () => {
  const email = process.env.ADMIN_EMAIL?.toLowerCase().trim(); const pw = process.env.ADMIN_PASSWORD ?? '';
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('ADMIN_EMAIL inválido');
  if (pw.length < 12 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw new Error('ADMIN_PASSWORD: mínimo 12 caracteres, con letras y números');
  await db.country.upsert({ where: { code: 'AR' }, update: {}, create: { code: 'AR', name: 'Argentina', currency: 'ARS', dataRegion: 'sa-east' } });
  const passwordHash = await bcrypt.hash(pw, 12);
  await db.user.upsert({ where: { email }, update: { role: 'ADMIN', passwordHash, emailVerified: true, active: true }, create: { email, role: 'ADMIN', firstName: 'Admin', lastName: 'HI DOC', passwordHash, emailVerified: true } });
  console.log(`Administrador listo: ${email}`);
})().catch((e) => { console.error(e.message); process.exit(1); }).finally(() => db.$disconnect());
