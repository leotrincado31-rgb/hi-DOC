import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../src/lib/db.ts';
import { applyBillingEvent, createCheckout, cancelAtPeriodEnd, downgradeExpired, isPaidActive, addMonth, GRACE_DAYS } from '../src/modules/billing/service.ts';
import { limitsFor } from '../src/modules/billing/limits.ts';
import { getBillingProvider, signBody, verifySignature, BillingNotConfigured } from '../src/modules/billing/provider.ts';

const doc = await db.doctor.findFirstOrThrow({ where: { user: { email: 'martin.gimenez@hidoc.demo' } } });
const free = await db.plan.findUniqueOrThrow({ where: { code: 'FREE' } });
async function reset() { await db.payment.deleteMany({ where: { subscription: { doctorId: doc.id } } }); await db.subscription.deleteMany({ where: { doctorId: doc.id } });
  await db.checkout.deleteMany({ where: { doctorId: doc.id } }); await db.billingEvent.deleteMany({ where: { provider: 'simulator' } }); await db.doctor.update({ where: { id: doc.id }, data: { planId: free.id } }); }
after(async () => { await reset(); await db.$disconnect(); });
const DAY = 86_400_000;

test('Free no tiene IA; pago aprobado activa Premium y es idempotente', async () => {
  await reset();
  assert.equal((await limitsFor(doc.id)).aiEnabled, false);
  const c = await createCheckout(doc.id, 'PREMIUM', 'simulator');
  const ev = { provider: 'simulator', eventId: 'e1', type: 'PAYMENT_SUCCEEDED' as const, checkoutId: c.id };
  assert.deepEqual(await applyBillingEvent(ev), { duplicate: false, applied: true });
  assert.deepEqual(await applyBillingEvent(ev), { duplicate: true, applied: false });
  assert.equal((await limitsFor(doc.id)).aiEnabled, true);
  assert.equal(await db.payment.count({ where: { subscription: { doctorId: doc.id }, status: 'PAID' } }), 1);
  const s = await db.subscription.findUniqueOrThrow({ where: { doctorId: doc.id } });
  assert.ok(s.currentPeriodEnd!.getTime() > Date.now() + 27 * DAY);
});
test('pago rechazado no cambia el plan', async () => {
  await reset();
  const c = await createCheckout(doc.id, 'PREMIUM', 'simulator');
  await applyBillingEvent({ provider: 'simulator', eventId: 'f1', type: 'PAYMENT_FAILED', checkoutId: c.id });
  assert.equal((await limitsFor(doc.id)).aiEnabled, false);
  assert.equal((await db.checkout.findUniqueOrThrow({ where: { id: c.id } })).status, 'FAILED');
});
test('renovación extiende desde el vencimiento; fallo → PAST_DUE con gracia; luego vuelve a Free', async () => {
  await reset();
  const c = await createCheckout(doc.id, 'PREMIUM', 'simulator');
  await applyBillingEvent({ provider: 'simulator', eventId: 'a', type: 'PAYMENT_SUCCEEDED', checkoutId: c.id });
  const s1 = await db.subscription.findUniqueOrThrow({ where: { doctorId: doc.id } });
  await applyBillingEvent({ provider: 'simulator', eventId: 'b', type: 'PAYMENT_SUCCEEDED', subscriptionRef: s1.providerRef! });
  const s2 = await db.subscription.findUniqueOrThrow({ where: { doctorId: doc.id } });
  assert.equal(s2.currentPeriodEnd!.getTime(), addMonth(s1.currentPeriodEnd!).getTime());
  await applyBillingEvent({ provider: 'simulator', eventId: 'c', type: 'PAYMENT_FAILED', subscriptionRef: s1.providerRef! });
  assert.equal((await db.subscription.findUniqueOrThrow({ where: { doctorId: doc.id } })).status, 'PAST_DUE');
  assert.equal((await limitsFor(doc.id)).aiEnabled, true); // vigente
  // vencido dentro de gracia → sigue; fuera de gracia → Free
  const plan = { code: 'PREMIUM' };
  assert.equal(isPaidActive({ status: 'PAST_DUE', currentPeriodEnd: new Date(Date.now() - (GRACE_DAYS - 1) * DAY), cancelAtPeriodEnd: false, plan }), true);
  assert.equal(isPaidActive({ status: 'PAST_DUE', currentPeriodEnd: new Date(Date.now() - (GRACE_DAYS + 1) * DAY), cancelAtPeriodEnd: false, plan }), false);
  await db.subscription.update({ where: { doctorId: doc.id }, data: { currentPeriodEnd: new Date(Date.now() - 10 * DAY) } });
  assert.equal((await limitsFor(doc.id)).aiEnabled, false); // lazy
  assert.ok(await downgradeExpired() >= 1);
  assert.equal((await db.doctor.findUniqueOrThrow({ where: { id: doc.id } })).planId, free.id);
});
test('cancelar mantiene acceso hasta fin de período, sin gracia', async () => {
  await reset();
  const c = await createCheckout(doc.id, 'PREMIUM', 'simulator');
  await applyBillingEvent({ provider: 'simulator', eventId: 'x', type: 'PAYMENT_SUCCEEDED', checkoutId: c.id });
  await cancelAtPeriodEnd(doc.id);
  assert.equal((await limitsFor(doc.id)).aiEnabled, true);
  await db.subscription.update({ where: { doctorId: doc.id }, data: { currentPeriodEnd: new Date(Date.now() - DAY) } });
  assert.equal((await limitsFor(doc.id)).aiEnabled, false);
});
test('no se contrata FREE/inexistente; proveedores no implementados y simulador en producción rechazados', async () => {
  await assert.rejects(createCheckout(doc.id, 'FREE', 'simulator'));
  await assert.rejects(createCheckout(doc.id, 'NOPE', 'simulator'));
  assert.throws(() => getBillingProvider('mercadopago'), BillingNotConfigured);
  const env = process.env as Record<string, string | undefined>; const old = [env.NODE_ENV, env.BILLING_ALLOW_SIMULATOR];
  env.NODE_ENV = 'production'; delete env.BILLING_ALLOW_SIMULATOR;
  assert.throws(() => getBillingProvider('simulator'), BillingNotConfigured);
  env.NODE_ENV = old[0]; if (old[1]) env.BILLING_ALLOW_SIMULATOR = old[1];
});
test('firma HMAC del webhook', () => {
  const raw = '{"eventId":"1"}'; const sig = signBody(raw, 's3cret');
  assert.ok(verifySignature(raw, sig, 's3cret')); assert.ok(!verifySignature(raw + ' ', sig, 's3cret')); assert.ok(!verifySignature(raw, '', 's3cret'));
});
test('plan con IA sin tope definido recibe el tope por defecto (no 0)', async () => {
  const lucia = await db.doctor.findFirstOrThrow({ where: { user: { email: 'lucia.fernandez@hidoc.demo' } } });
  const l = await limitsFor(lucia.id);
  assert.equal(l.aiEnabled, true); assert.ok((l.aiTokensMonthly ?? 0) > 0);
});
