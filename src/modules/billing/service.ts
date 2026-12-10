import { db } from '@/lib/db';
import { Prisma } from '@prisma/client';
import type { BillingEvent } from './provider';

export const GRACE_DAYS = 7; // días de gracia tras un cobro fallido o vencimiento antes de volver a Free
const DAY = 86_400_000;

export function addMonth(d: Date): Date { const r = new Date(d); const day = r.getUTCDate(); r.setUTCDate(1); r.setUTCMonth(r.getUTCMonth() + 1);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate(); r.setUTCDate(Math.min(day, last)); return r; }

type SubLike = { status: string; currentPeriodEnd: Date | null; cancelAtPeriodEnd: boolean; plan: { code: string } };
/** ¿La suscripción sigue dando acceso al plan pago? Función pura (se evalúa en cada lectura, no depende de un cron). */
export function isPaidActive(sub: SubLike, now = new Date()): boolean {
  if (sub.plan.code === 'FREE' || sub.status === 'CANCELED') return false;
  if (!sub.currentPeriodEnd) return true;
  const until = sub.currentPeriodEnd.getTime() + (sub.cancelAtPeriodEnd ? 0 : GRACE_DAYS * DAY);
  return now.getTime() <= until;
}

export async function createCheckout(doctorId: string, planCode: string, provider: string) {
  const plan = await db.plan.findFirst({ where: { code: planCode, active: true, audience: 'DOCTOR' } });
  if (!plan || plan.priceMonthly <= 0) throw new Error('Plan no disponible para contratación directa');
  return db.checkout.create({ data: { doctorId, planId: plan.id, provider } });
}

/** Aplica un evento de pago. Idempotente: un mismo (proveedor, eventId) se procesa una sola vez. */
export async function applyBillingEvent(e: BillingEvent): Promise<{ duplicate: boolean; applied: boolean }> {
  try { await db.billingEvent.create({ data: { provider: e.provider, eventId: e.eventId, type: e.type } }); }
  catch (err) { if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return { duplicate: true, applied: false }; throw err; }

  const now = new Date();
  const checkout = e.checkoutId ? await db.checkout.findUnique({ where: { id: e.checkoutId } }) : null;
  const sub = e.subscriptionRef ? await db.subscription.findFirst({ where: { providerRef: e.subscriptionRef }, include: { plan: true } }) : null;
  if (!checkout && !sub) return { duplicate: false, applied: false };

  if (e.type === 'PAYMENT_SUCCEEDED') {
    const doctorId = checkout?.doctorId ?? sub!.doctorId;
    const plan = await db.plan.findUniqueOrThrow({ where: { id: checkout?.planId ?? sub!.planId } });
    const cur = await db.subscription.findUnique({ where: { doctorId } });
    // Si ya tenía el mismo plan vigente, se extiende desde su vencimiento (no se pierden días pagos)
    const base = cur && cur.planId === plan.id && cur.currentPeriodEnd && cur.currentPeriodEnd > now ? cur.currentPeriodEnd : now;
    const data = { planId: plan.id, status: 'ACTIVE' as const, provider: e.provider, providerRef: checkout?.id ?? sub!.providerRef, currentPeriodEnd: addMonth(base), cancelAtPeriodEnd: false };
    const s = await db.subscription.upsert({ where: { doctorId }, create: { doctorId, ...data }, update: data });
    await db.doctor.update({ where: { id: doctorId }, data: { planId: plan.id } });
    await db.payment.create({ data: { subscriptionId: s.id, amount: plan.priceMonthly, currency: plan.currency, status: 'PAID', providerRef: e.eventId } });
    if (checkout) await db.checkout.update({ where: { id: checkout.id }, data: { status: 'PAID' } });
    return { duplicate: false, applied: true };
  }
  if (e.type === 'PAYMENT_FAILED') {
    if (checkout) await db.checkout.update({ where: { id: checkout.id }, data: { status: 'FAILED' } });
    const target = sub ?? (await db.subscription.findUnique({ where: { doctorId: checkout!.doctorId }, include: { plan: true } }));
    const plan = await db.plan.findUniqueOrThrow({ where: { id: checkout?.planId ?? sub!.planId } });
    if (target) {
      await db.payment.create({ data: { subscriptionId: target.id, amount: plan.priceMonthly, currency: plan.currency, status: 'FAILED', providerRef: e.eventId } });
      // Un fallo en una renovación pasa a PAST_DUE (con días de gracia); un fallo en el alta no cambia el plan actual
      if (sub && sub.plan.code !== 'FREE') await db.subscription.update({ where: { id: sub.id }, data: { status: 'PAST_DUE' } });
    }
    return { duplicate: false, applied: true };
  }
  // SUBSCRIPTION_CANCELED (iniciada en el proveedor): conserva el acceso hasta el fin del período pago
  if (sub) await db.subscription.update({ where: { id: sub.id }, data: { cancelAtPeriodEnd: true } });
  return { duplicate: false, applied: !!sub };
}

export async function cancelAtPeriodEnd(doctorId: string) {
  await db.subscription.updateMany({ where: { doctorId, plan: { code: { not: 'FREE' } } }, data: { cancelAtPeriodEnd: true } });
}
export async function resumeSubscription(doctorId: string) {
  await db.subscription.updateMany({ where: { doctorId, cancelAtPeriodEnd: true }, data: { cancelAtPeriodEnd: false } });
}

/** Persiste los vencimientos (la lectura ya los respeta sin esto). Invocar por cron. */
export async function downgradeExpired(now = new Date()) {
  const free = await db.plan.findUniqueOrThrow({ where: { code: 'FREE' } });
  const subs = await db.subscription.findMany({ where: { plan: { code: { not: 'FREE' } } }, include: { plan: true } });
  let n = 0;
  for (const s of subs) if (!isPaidActive(s, now)) {
    await db.subscription.update({ where: { id: s.id }, data: { planId: free.id, status: 'ACTIVE', currentPeriodEnd: null, cancelAtPeriodEnd: false, providerRef: null } });
    await db.doctor.update({ where: { id: s.doctorId }, data: { planId: free.id } }); n++;
  }
  return n;
}
