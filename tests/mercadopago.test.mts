import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const { connectAccount, paymentLink, syncPayment, syncAppointment } = await import('../src/modules/mercadopago/service.ts');
const { voidCollection, collect } = await import('../src/modules/collections/service.ts');

// Mercado Pago simulado: la API real no es accesible desde las pruebas
const payments = new Map<string, any>(); const sent: any[] = []; let prefs = 0;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
globalThis.fetch = (async (u: any, init: any) => {
  const url = new URL(String(u)); assert.equal(url.host, 'api.mercadopago.com');
  const token = String(init.headers.authorization).slice(7);
  if (token.includes('malo')) return json({}, 401);
  const acc = token.includes('otra') ? 222 : 111;
  if (url.pathname === '/users/me') return json({ id: acc, nickname: `CUENTA${acc}` });
  if (url.pathname === '/checkout/preferences') { sent.push(JSON.parse(init.body)); return json({ id: `p${++prefs}`, init_point: `https://mp.test/pagar/${prefs}` }); }
  if (url.pathname === '/v1/payments/search') return json({ results: [...payments.values()].filter((p) => p.external_reference === url.searchParams.get('external_reference')) });
  const p = payments.get(url.pathname.split('/').pop()!);
  return p && p.collector_id === acc ? json(p) : json({}, 404);
}) as typeof fetch;

const tag = `mp${Date.now()}`; const users: string[] = [];
const PAY = String(Date.now()) + '5'; // número de pago único por corrida, como los reales
async function make(n: string, role: 'DOCTOR' | 'PATIENT') {
  const u = await db.user.create({ data: { email: `${tag}-${n}@test.local`, passwordHash: '!', role, firstName: 'Nombre', lastName: `${tag}${n}`,
    ...(role === 'DOCTOR' ? { doctor: { create: { slug: `${tag}-${n}`, licenseNumber: '1', licenseJurisdiction: 'SJ', consultationFee: 1000 } } } : { patient: { create: {} } }) }, include: { doctor: true, patient: true } });
  users.push(u.id); return u;
}
after(async () => {
  const ids = (await db.doctor.findMany({ where: { userId: { in: users } }, select: { id: true } })).map((d) => d.id);
  await db.mpPayment.deleteMany({ where: { id: `mp:${PAY}` } });
  await db.collection.deleteMany({ where: { appointment: { doctorId: { in: ids } } } });
  await db.appointment.deleteMany({ where: { doctorId: { in: ids } } });
  await db.auditLog.deleteMany({ where: { OR: [{ userId: { in: users } }, { entityId: { in: ids } }] } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  await db.$disconnect();
});

test('mercado pago: el cobro sólo sale de lo que confirma la API', async () => {
  const d = await make('d', 'DOCTOR'), d2 = await make('e', 'DOCTOR'), pa = await make('p', 'PATIENT');
  const doctorId = d.doctor!.id;
  assert.ok(!(await connectAccount(d.id, doctorId, 'cualquiera')).ok);
  assert.ok(!(await connectAccount(d.id, doctorId, 'APP_USR-malo-000000000000000000')).ok);
  assert.ok((await connectAccount(d.id, doctorId, 'APP_USR-buena-000000000000000000')).ok);
  assert.ok((await connectAccount(d2.id, d2.doctor!.id, 'APP_USR-otra-000000000000000000')).ok);
  const stored = await db.mercadoPagoAccount.findUniqueOrThrow({ where: { doctorId } });
  assert.doesNotMatch(stored.tokenEnc, /APP_USR/);

  const start = new Date(Date.now() + 86400000);
  const appt = await db.appointment.create({ data: { doctorId, patientId: pa.patient!.id, startsAt: start, endsAt: new Date(start.getTime() + 1800000), type: 'IN_PERSON', reason: 'motivo privado' } });
  assert.ok(!(await paymentLink(pa.id, { id: appt.id, patientId: 'otro' })).ok, 'turno ajeno');
  const l1 = await paymentLink(pa.id, { id: appt.id, patientId: pa.patient!.id }); assert.ok(l1.ok);
  const l2 = await paymentLink(d.id, { id: appt.id, doctorId }); assert.ok(l2.ok && l2.url === l1.url, 'reutiliza el link');
  assert.doesNotMatch(JSON.stringify(sent), new RegExp(`motivo privado|${pa.lastName}|@test`), 'no viajan datos del paciente');
  const ref = sent[0].external_reference; const total = () => db.collection.findMany({ where: { appointmentId: appt.id, voidedAt: null } });

  const pay = (id: number | string, x: object) => payments.set(String(id), { id: String(id), status: 'approved', external_reference: ref, transaction_amount: 1000, currency_id: 'ARS', collector_id: 111, ...x });
  pay(1, { status: 'pending' }); assert.equal(await syncPayment(doctorId, '1'), 'pending');
  pay(2, { external_reference: 'otra-cosa' }); assert.equal(await syncPayment(doctorId, '2'), 'ignored');
  pay(3, { currency_id: 'USD' }); assert.equal(await syncPayment(doctorId, '3'), 'ignored');
  pay(4, { collector_id: 222 }); assert.equal(await syncPayment(d2.doctor!.id, '4'), 'ignored', 'otro profesional no puede acreditarlo');
  assert.equal(await syncPayment(doctorId, '99'), 'ignored');
  assert.equal((await total()).length, 0);

  pay(PAY, {});
  await Promise.all([syncPayment(doctorId, PAY), syncPayment(doctorId, PAY), syncAppointment(doctorId, appt.id)]);
  let list = await total(); assert.equal(list.length, 1, 'un pago se registra una sola vez'); assert.equal(list[0].method, 'MERCADOPAGO');
  assert.equal((await db.appointment.findUniqueOrThrow({ where: { id: appt.id } })).fee, 1000);
  assert.ok(!(await paymentLink(d.id, { id: appt.id, doctorId })).ok, 'ya pagado');
  assert.ok(!(await voidCollection({ uid: d.id, doctorId }, list[0].id, 'a mano')).ok, 'no se anula a mano');
  assert.ok(!(await collect({ uid: d.id, doctorId }, appt.id, { amount: 1, method: 'MERCADOPAGO' })).ok, 'no se carga a mano');

  pay(PAY, { transaction_amount_refunded: 400 }); await syncPayment(doctorId, PAY);
  assert.equal((await total())[0].amount, 600);
  pay(PAY, { status: 'refunded' }); assert.equal(await syncPayment(doctorId, PAY), 'voided');
  assert.equal((await total()).length, 0);
});
