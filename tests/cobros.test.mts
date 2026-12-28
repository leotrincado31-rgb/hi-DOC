import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const { createPatient } = await import('../src/modules/patients/service.ts');
const { collect, setFee, voidCollection } = await import('../src/modules/collections/service.ts');
const { parseAmount, balanceOf } = await import('../src/modules/collections/methods.ts');
const { appointmentHistory } = await import('../src/modules/agenda/history.ts');

const tag = `cb${Date.now()}`;
const users: string[] = [];
async function makeDoctor(n: string) {
  const u = await db.user.create({ data: { email: `${tag}-${n}@test.local`, passwordHash: '!', role: 'DOCTOR', firstName: 'Doc', lastName: n,
    doctor: { create: { slug: `${tag}-${n}`, licenseNumber: 'MP-1', licenseJurisdiction: 'San Juan' } } }, include: { doctor: true } });
  users.push(u.id);
  return { uid: u.id, doctorId: u.doctor!.id };
}
after(async () => {
  const ids = (await db.doctor.findMany({ where: { userId: { in: users } }, select: { id: true } })).map((d) => d.id);
  await db.collection.deleteMany({ where: { appointment: { doctorId: { in: ids } } } });
  await db.appointment.deleteMany({ where: { doctorId: { in: ids } } });
  const managed = await db.patient.findMany({ where: { createdByDoctorId: { in: ids } }, select: { userId: true } });
  const all = [...users, ...managed.map((p) => p.userId)];
  await db.auditLog.deleteMany({ where: { userId: { in: all } } });
  await db.user.deleteMany({ where: { id: { in: all } } });
  await db.$disconnect();
});

test('importes: pesos enteros, sin redondear en silencio', () => {
  assert.equal(parseAmount('15000'), 15000); assert.equal(parseAmount('$ 15.000'), 15000);
  for (const bad of ['', '-5', '10,50', '10.5', '1e5', 'mil', '999999999999']) assert.equal(parseAmount(bad), null, bad);
  assert.deepEqual(balanceOf(100, [{ amount: 40, voidedAt: null }, { amount: 30, voidedAt: new Date() }]), { paid: 40, due: 60 });
});

test('cobro: parcial, sin cobrar de más, anulación con motivo y sólo del profesional', async () => {
  const a = await makeDoctor('a'), b = await makeDoctor('b');
  const p = await createPatient(a, { firstName: 'Pago', lastName: tag }); assert.ok(p.ok);
  const start = new Date(Date.now() + 86_400_000);
  const { id } = await db.appointment.create({ data: { doctorId: a.doctorId, patientId: p.patientId, startsAt: start, endsAt: new Date(start.getTime() + 18e5), type: 'IN_PERSON' } });
  assert.ok(!(await collect(a, id, { amount: 100, method: 'CASH' })).ok, 'sin valor cargado');
  assert.ok(!(await collect(b, id, { amount: 100, method: 'CASH', fee: 100 })).ok, 'turno ajeno');
  assert.ok((await collect(a, id, { amount: 40, method: 'CASH', fee: 100 })).ok);
  assert.ok(!(await collect(a, id, { amount: 61, method: 'DEBIT' })).ok, 'más que el saldo');
  assert.ok(!(await collect(a, id, { amount: 1, method: 'CHEQUE' })).ok);
  assert.ok(!(await setFee(a, id, 30)).ok, 'valor menor que lo cobrado');
  // Dos cobros a la vez por el total del saldo: entra uno solo
  const both = await Promise.all([collect(a, id, { amount: 60, method: 'TRANSFER' }), collect(a, id, { amount: 60, method: 'TRANSFER' })]);
  assert.equal(both.filter((r) => r.ok).length, 1);
  const c = await db.collection.findFirstOrThrow({ where: { appointmentId: id, amount: 40 } });
  assert.ok(!(await voidCollection(a, c.id, ' ')).ok, 'sin motivo');
  assert.ok(!(await voidCollection(b, c.id, 'no es mío')).ok);
  assert.ok((await voidCollection(a, c.id, 'Cargado dos veces')).ok);
  assert.ok(!(await voidCollection(a, c.id, 'otra vez')).ok);
  const list = await db.collection.findMany({ where: { appointmentId: id } });
  assert.equal(list.length, 2, 'el anulado no se borra'); assert.deepEqual(balanceOf(100, list), { paid: 60, due: 40 });
  await db.appointment.update({ where: { id }, data: { status: 'CANCELLED_BY_DOCTOR' } });
  assert.ok(!(await collect(a, id, { amount: 1, method: 'CASH' })).ok, 'turno cancelado');
  const h = (await appointmentHistory(id)).map((e) => e.text).join(' | ');
  assert.match(h, /Cobro de .*efectivo.*Cobro anulado/s);
});
