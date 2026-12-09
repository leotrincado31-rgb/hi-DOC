import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const { encryptField, decryptField } = await import('../src/lib/crypto.ts');
const { getAvailableSlots } = await import('../src/modules/agenda/slots.ts');
const { searchDoctors, haversineKm } = await import('../src/modules/doctors/search.ts');

test('cifrado AES-GCM: ida y vuelta, aleatorio y detecta manipulación', () => {
  const c1 = encryptField('Dolor torácico opresivo')!, c2 = encryptField('Dolor torácico opresivo')!;
  assert.equal(decryptField(c1), 'Dolor torácico opresivo');
  assert.notEqual(c1, c2);
  assert.ok(!c1.includes('Dolor'));
  const parts = c1.split(':'); parts[3] = Buffer.from('xxxxxxxx').toString('base64');
  assert.throws(() => decryptField(parts.join(':')));
});

test('haversine Buenos Aires–Córdoba ≈ 645 km', () => {
  const d = haversineKm({ lat: -34.6037, lng: -58.3816 }, { lat: -31.4201, lng: -64.1888 });
  assert.ok(d > 630 && d < 660, String(d));
});

test('slots: sólo en horario de atención, sin pasado y sin turnos ocupados', async () => {
  const doc = await db.doctor.findFirstOrThrow({ where: { slug: 'dr-lucia-fernandez' } });
  const slots = await getAvailableSlots(doc.id, 14);
  assert.ok(slots.length > 0);
  for (const s of slots) {
    assert.ok(s.startsAt > new Date());
    const h = new Date(s.startsAt.getTime() - 3 * 3600_000).getUTCHours();
    assert.ok(h >= 9 && h < 13, `hora fuera de rango ${h}`);
  }
});

test('BD impide doble reserva concurrente del mismo horario', async () => {
  const doc = await db.doctor.findFirstOrThrow({ where: { slug: 'dr-lucia-fernandez' } });
  const patient = await db.patient.findFirstOrThrow();
  const slot = (await getAvailableSlots(doc.id, 14))[5];
  const attempt = () => db.appointment.create({ data: { doctorId: doc.id, patientId: patient.id, startsAt: slot.startsAt, endsAt: slot.endsAt, type: slot.type } });
  const results = await Promise.allSettled([attempt(), attempt(), attempt(), attempt()]);
  const ok = results.filter((r) => r.status === 'fulfilled').length;
  assert.equal(ok, 1, 'exactamente una reserva debe prosperar');
  const after = await getAvailableSlots(doc.id, 14);
  assert.ok(!after.some((s) => s.startsAt.getTime() === slot.startsAt.getTime()), 'el slot ocupado no debe ofrecerse');
  // un turno cancelado libera el horario
  await db.appointment.updateMany({ where: { doctorId: doc.id, startsAt: slot.startsAt }, data: { status: 'CANCELLED_BY_PATIENT' } });
  assert.ok((await getAvailableSlots(doc.id, 14)).some((s) => s.startsAt.getTime() === slot.startsAt.getTime()));
  await db.appointment.deleteMany({ where: { doctorId: doc.id, startsAt: slot.startsAt } });
});

test('buscador: filtros y distancia', async () => {
  const verified = await searchDoctors({ verified: true });
  assert.ok(verified.every((d) => d.verification === 'VERIFIED'));
  const cba = await searchDoctors({ city: 'Córdoba' });
  assert.equal(cba.length, 1);
  const near = await searchDoctors({ lat: -34.6037, lng: -58.3816, radiusKm: 10 });
  assert.ok(near.length >= 2 && near.every((d) => d.distanceKm! <= 10));
  const virtual = await searchDoctors({ modality: 'VIRTUAL' });
  assert.ok(virtual.every((d) => d.modality !== 'IN_PERSON'));
});
test.after(() => db.$disconnect());
