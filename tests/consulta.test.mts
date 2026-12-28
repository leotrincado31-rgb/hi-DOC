import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const { decryptField } = await import('../src/lib/crypto.ts');
const { createPatient } = await import('../src/modules/patients/service.ts');
const { openEncounter, persistEncounter } = await import('../src/modules/clinical/encounter.ts');
const { parseVitals, formatVitals } = await import('../src/modules/clinical/vitals.ts');
const { ENC_FIELDS } = await import('../src/lib/enc-fields.ts');

const tag = `co${Date.now()}`;
const users: string[] = [];
async function makeDoctor(n: string) {
  const u = await db.user.create({ data: { email: `${tag}-${n}@test.local`, passwordHash: '!', role: 'DOCTOR', firstName: 'Doc', lastName: n,
    doctor: { create: { slug: `${tag}-${n}`, licenseNumber: 'MP-1', licenseJurisdiction: 'San Juan' } } }, include: { doctor: true } });
  users.push(u.id);
  return { uid: u.id, doctorId: u.doctor!.id };
}
after(async () => {
  const ids = (await db.doctor.findMany({ where: { userId: { in: users } }, select: { id: true } })).map((d) => d.id);
  await db.encounter.deleteMany({ where: { doctorId: { in: ids } } });
  await db.appointment.deleteMany({ where: { doctorId: { in: ids } } });
  const managed = await db.patient.findMany({ where: { createdByDoctorId: { in: ids } }, select: { userId: true } });
  const all = [...users, ...managed.map((p) => p.userId)];
  await db.auditLog.deleteMany({ where: { userId: { in: all } } });
  await db.user.deleteMany({ where: { id: { in: all } } });
  await db.$disconnect();
});

test('signos vitales: coma decimal, rangos e IMC', () => {
  const r = parseVitals({ sys: '120', dia: '80', temp: '37,2', weight: '70', height: '170', hr: 'ochenta', spo2: '200' });
  assert.deepEqual(r.invalid, ['Frecuencia cardíaca', 'Saturación O₂']);
  assert.equal(formatVitals(r.values), 'TA 120/80 mmHg · Temperatura 37,2 °C · Peso 70 kg · Talla 170 cm · IMC 24,2');
});

test('consulta: en consulta, guardado con revisión, firma y turno atendido', async () => {
  const a = await makeDoctor('a'), b = await makeDoctor('b');
  const p = await createPatient(a, { firstName: 'Lía', lastName: tag }); assert.ok(p.ok);
  const now = new Date();
  const appt = await db.appointment.create({ data: { doctorId: a.doctorId, patientId: p.patientId, startsAt: now, endsAt: new Date(now.getTime() + 18e5), type: 'IN_PERSON' } });
  assert.equal(await openEncounter(b, p.patientId, appt.id), null, 'sin acceso');
  const id = (await openEncounter(a, p.patientId, appt.id))!;
  assert.equal((await db.appointment.findUniqueOrThrow({ where: { id: appt.id } })).status, 'IN_PROGRESS');
  assert.equal(await openEncounter(a, p.patientId, appt.id), id, 'reabre la misma');
  const base = { encounterId: id, rev: 0, reason: 'Control', vitals: { temp: '3' }, diagnoses: [{ label: 'Faringitis', kind: 'CONFIRMADO' as const }, { label: '  ', kind: 'PRESUNTIVO' as const }] };
  // El guardado automático no pierde el texto porque un signo esté a medio escribir; guardar a mano sí avisa
  const auto = await persistEncounter(a, base, 'auto'); assert.ok(auto.ok && auto.warning); assert.equal(auto.rev, 1);
  assert.ok(!(await persistEncounter(a, { ...base, rev: 1 }, 'draft')).ok);
  const stale = await persistEncounter(a, { ...base, reason: 'texto viejo', vitals: {} }, 'auto'); assert.ok(!stale.ok && /otra pantalla/.test(stale.error));
  assert.ok(!(await persistEncounter(b, { ...base, rev: 1 }, 'auto')).ok);
  const signed = await persistEncounter(a, { ...base, rev: 1, vitals: { temp: '37.5' } }, 'sign'); assert.ok(signed.ok);
  const e = await db.encounter.findUniqueOrThrow({ where: { id }, include: { diagnoses: true } });
  assert.equal(e.status, 'SIGNED'); assert.equal(decryptField(e.reasonEnc), 'Control');
  assert.deepEqual(e.diagnoses.map((d) => [d.label, d.kind]), [['Faringitis', 'CONFIRMADO']]);
  assert.deepEqual(JSON.parse(decryptField(e.vitalsEnc)), { temp: 37.5 }); assert.ok(!e.vitalsEnc!.includes('37.5'));
  assert.ok(ENC_FIELDS.encounter.includes('vitalsEnc'), 'la rotación de claves lo cubre');
  const done = await db.appointment.findUniqueOrThrow({ where: { id: appt.id } });
  assert.equal(done.status, 'COMPLETED'); assert.ok(done.reviewToken);
  const late = await persistEncounter(a, { ...base, rev: 2, vitals: {} }, 'auto'); assert.ok(!late.ok && /firmada/.test(late.error));
});

test('consulta: un turno ajeno o de otro día no cambia de estado', async () => {
  const a = await makeDoctor('c'), b = await makeDoctor('d');
  const p = await createPatient(a, { firstName: 'Uno', lastName: `${tag}-x` }); const q = await createPatient(b, { firstName: 'Dos', lastName: `${tag}-y` }); assert.ok(p.ok && q.ok);
  const later = new Date(Date.now() + 5 * 86_400_000);
  const mk = (doctorId: string, patientId: string) => db.appointment.create({ data: { doctorId, patientId, startsAt: later, endsAt: new Date(later.getTime() + 18e5), type: 'IN_PERSON' } });
  const foreign = await mk(b.doctorId, q.patientId), future = await mk(a.doctorId, p.patientId);
  const id = (await openEncounter(a, p.patientId, foreign.id))!;
  assert.equal((await db.encounter.findUniqueOrThrow({ where: { id } })).appointmentId, null);
  await openEncounter(a, p.patientId, future.id);
  for (const x of [foreign, future]) assert.equal((await db.appointment.findUniqueOrThrow({ where: { id: x.id } })).status, 'SCHEDULED');
});
