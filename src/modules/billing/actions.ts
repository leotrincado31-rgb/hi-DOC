'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { randomUUID } from 'node:crypto';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { rateLimit } from '@/lib/rate-limit';
import { currentDoctor } from '@/modules/clinical/access';
import { BillingNotConfigured, getBillingProvider } from './provider';
import { applyBillingEvent, cancelAtPeriodEnd, createCheckout, resumeSubscription } from './service';

export async function startCheckout(fd: FormData) {
  const { session, doctor } = await currentDoctor();
  if (!rateLimit(`checkout:${session.uid}`, 10, 10 * 60_000)) redirect('/doctor/plan?error=limite');
  let url: string;
  try {
    const provider = getBillingProvider();
    const c = await createCheckout(doctor.id, String(fd.get('plan')), provider.id);
    await audit(session.uid, 'CHECKOUT_START', 'Checkout', c.id);
    url = provider.createCheckoutUrl(c.id);
  } catch (e) { redirect(`/doctor/plan?error=${encodeURIComponent(e instanceof BillingNotConfigured || e instanceof Error ? e.message : 'error')}`); }
  redirect(url);
}

/** SÓLO SIMULADOR: reproduce lo que haría el webhook de un proveedor real. */
export async function simulatePayment(fd: FormData) {
  const { session, doctor } = await currentDoctor();
  const provider = getBillingProvider(); if (!provider.simulated) redirect('/doctor/plan');
  const checkoutId = String(fd.get('checkout'));
  const c = await db.checkout.findUnique({ where: { id: checkoutId } });
  if (!c || c.doctorId !== doctor.id || c.status !== 'PENDING') redirect('/doctor/plan');
  const ok = fd.get('result') === 'approve';
  await applyBillingEvent({ provider: 'simulator', eventId: randomUUID(), type: ok ? 'PAYMENT_SUCCEEDED' : 'PAYMENT_FAILED', checkoutId });
  await audit(session.uid, ok ? 'PAYMENT_SIMULATED_OK' : 'PAYMENT_SIMULATED_FAIL', 'Checkout', checkoutId);
  redirect(`/doctor/plan?pago=${ok ? 'ok' : 'fallido'}`);
}

export async function cancelSubscription() {
  const { session, doctor } = await currentDoctor();
  await cancelAtPeriodEnd(doctor.id); await audit(session.uid, 'SUBSCRIPTION_CANCEL', 'Doctor', doctor.id); revalidatePath('/doctor/plan');
}
export async function resumeSub() {
  const { session, doctor } = await currentDoctor();
  await resumeSubscription(doctor.id); await audit(session.uid, 'SUBSCRIPTION_RESUME', 'Doctor', doctor.id); revalidatePath('/doctor/plan');
}
