'use server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { db } from '@/lib/db';
import { createSession, destroySession, createPending } from '@/lib/session';
import { rateLimitDb } from '@/lib/rate-limit-db';
import { sendVerificationEmail } from './email-tokens';
import { consentsFrom } from '@/modules/legal/consents';
import { phoneSchema } from './phone';
import { LEGAL_VERSION } from '@/modules/legal/documents';
import { rateLimit } from '@/lib/rate-limit';
import { audit } from '@/lib/audit';

export type FormState = { error?: string } | undefined;

const password = z.string().min(10, 'La contraseña debe tener al menos 10 caracteres')
  .regex(/[A-Za-z]/, 'Debe incluir letras').regex(/\d/, 'Debe incluir números');

const base = z.object({
  email: z.string().email('Email inválido').toLowerCase(),
  password,
  firstName: z.string().trim().min(1, 'Nombre requerido').max(60),
  lastName: z.string().trim().min(1, 'Apellido requerido').max(60),
  phone: phoneSchema,
});
const doctorExtra = z.object({
  licenseNumber: z.string().trim().min(3, 'Matrícula requerida').max(30),
  licenseJurisdiction: z.string().trim().min(2, 'Jurisdicción requerida').max(60),
  specialty: z.string().min(1, 'Elegí una especialidad'),
});

const ip = async () => (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function register(_: FormState, fd: FormData): Promise<FormState> {
  if (!(await rateLimitDb(`reg:${await ip()}`, 8, 60_000 * 10))) return { error: 'Demasiados intentos. Probá en unos minutos.' };
  const kind = fd.get('kind') === 'DOCTOR' ? 'DOCTOR' : 'PATIENT';
  const raw = Object.fromEntries(fd);
  const parsed = base.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const consents = consentsFrom(kind, fd); if ('error' in consents) return consents; // aceptación expresa de contrato/declaración antes de crear la cuenta
  let extra: z.infer<typeof doctorExtra> | null = null;
  if (kind === 'DOCTOR') {
    const e = doctorExtra.safeParse(raw);
    if (!e.success) return { error: e.error.issues[0].message };
    extra = e.data;
  }
  if (await db.user.findUnique({ where: { email: d.email } })) return { error: 'Ya existe una cuenta con ese email' };

  const passwordHash = await bcrypt.hash(d.password, 12);
  const user = await db.$transaction(async (tx) => {
    const u = await tx.user.create({ data: { email: d.email, passwordHash, role: kind, firstName: d.firstName, lastName: d.lastName, phone: d.phone } });
    const addr = await ip();
    await tx.consent.createMany({ data: [...consents, 'DATA_PROCESSING' as const].map((type) => ({ userId: u.id, type, version: LEGAL_VERSION, granted: true, ip: addr })) });
    if (kind === 'PATIENT') await tx.patient.create({ data: { userId: u.id } });
    else {
      const free = await tx.plan.findUnique({ where: { code: 'FREE' } });
      const specialty = await tx.specialty.findUnique({ where: { id: extra!.specialty } });
      const base = slugify(`dr-${d.firstName}-${d.lastName}`);
      const slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
      const doc = await tx.doctor.create({
        data: { userId: u.id, slug, licenseNumber: extra!.licenseNumber, licenseJurisdiction: extra!.licenseJurisdiction, planId: free?.id,
          ...(specialty ? { specialties: { create: { specialtyId: specialty.id, isPrimary: true } } } : {}) },
      });
      if (free) await tx.subscription.create({ data: { doctorId: doc.id, planId: free.id } });
    }
    return u;
  });
  await audit(user.id, 'USER_REGISTER', 'User', user.id);
  await sendVerificationEmail(user.id, user.email, user.firstName).catch(() => {});
  await createSession({ uid: user.id, role: user.role, name: `${user.firstName} ${user.lastName}` });
  redirect(kind === 'DOCTOR' ? '/doctor' : '/paciente');
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') ?? '').toLowerCase().trim();
  const pass = String(fd.get('password') ?? '');
  if (!(await rateLimitDb(`login:${await ip()}:${email}`, 10, 60_000 * 10))) return { error: 'Demasiados intentos. Probá en unos minutos.' };
  const generic = { error: 'Email o contraseña incorrectos' };
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.active) { await bcrypt.compare(pass, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidi'); return generic; }
  if (user.lockedUntil && user.lockedUntil > new Date()) return { error: 'Cuenta bloqueada temporalmente por intentos fallidos. Probá más tarde.' };
  if (!(await bcrypt.compare(pass, user.passwordHash))) {
    const failed = user.failedLogins + 1;
    await db.user.update({ where: { id: user.id }, data: { failedLogins: failed, lockedUntil: failed >= 5 ? new Date(Date.now() + 15 * 60_000) : null, ...(failed >= 5 ? { failedLogins: 0 } : {}) } });
    await audit(user.id, 'LOGIN_FAILED', 'User', user.id);
    return generic;
  }
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  if (user.totpEnabled) { await createPending(user.id); redirect('/login/2fa'); }
  await audit(user.id, 'LOGIN', 'User', user.id);
  await createSession({ uid: user.id, role: user.role, name: `${user.firstName} ${user.lastName}` });
  redirect(user.role === 'DOCTOR' || user.role === 'CLINIC_ADMIN' ? '/doctor' : user.role === 'PATIENT' ? '/paciente' : user.role === 'SECRETARY' ? '/secretaria' : '/admin');
}

export async function logout() { await destroySession(); redirect('/'); }
