import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const { parseLocal } = await import('../src/modules/agenda/slots.ts');
const { createPatient, updatePatient } = await import('../src/modules/patients/service.ts');
const { canAccessPatient } = await import('../src/modules/clinical/access.ts');
const { getAvailableSlots } = await import('../src/modules/agenda/slots.ts');
const { bookForPatient, rescheduleForDoctor, cancelForDoctor, AGENDA_DAYS } = await import('../src/modules/agenda/service.ts');
const { appointmentHistory } = await import('../src/modules/agenda/history.ts');

const tag = `ag${Date.now()}`;
const users: string[] = [];
async function makeDoctor(n: string) {
  const u = await db.user.create({ data: { email: `${tag}-${n}@test.local`, passwordHash: '!', role: 'DOCTOR', firstName: 'Doc', lastName: n, emailVerified: true,
    doctor: { create: { slug: `${tag}-${n}`, licenseNumber: 'MP-1', licenseJurisdiction: 'San Juan', slotMinutes: 30, availability: { create: [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => [
      { weekday, startMin: 540, endMin: 720, type: 'IN_PERSON' as const }, { weekday, startMin: 900, endMin: 960, type: 'VIRTUAL' as const }]) } } } }, include: { doctor: true } });
  users.push(u.id);
  return { uid: u.id, doctorId: u.doctor!.id };
}
const data = { firstName: 'Rosa', lastName: tag, documentNumber: '12.345.678', email: 'rosa@example.com', phone: '2645550000' };

after(async () => {
  const docs = await db.doctor.findMany({ where: { userId: { in: users } }, select: { id: true } });
  const ids = docs.map((d) => d.id);
  const appts = await db.appointment.findMany({ where: { doctorId: { in: ids } }, select: { id: true } });
  await db.emailOutbox.deleteMany({ where: { OR: appts.map((a) => ({ refId: { startsWith: a.id } })).concat({ refId: { startsWith: 'none' } }) } });
  await db.appointment.deleteMany({ where: { doctorId: { in: ids } } });
  const managed = await db.patient.findMany({ where: { createdByDoctorId: { in: ids } }, select: { userId: true } });
  const all = [...users, ...managed.map((p) => p.userId)];
  await db.auditLog.deleteMany({ where: { userId: { in: all } } });
  await db.user.deleteMany({ where: { id: { in: all } } });
  await db.$disconnect();
});

test('bloqueos: la hora del formulario es la del consultorio, no la del servidor', () => {
  assert.equal(parseLocal('2026-12-28T10:00')!.toISOString(), '2026-12-28T13:00:00.000Z');
  assert.equal(parseLocal('2026-12-31T23:30')!.toISOString(), '2027-01-01T02:30:00.000Z');
  assert.equal(parseLocal('2026-02-31T10:00'), null);
  assert.equal(parseLocal('mañana'), null);
});

test('alta de paciente: sin acceso, sin duplicados y sin tocar cuentas existentes', async () => {
  const a = await makeDoctor('a'), b = await makeDoctor('b');
  const r = await createPatient(a, data); assert.ok(r.ok);
  const p = await db.patient.findUniqueOrThrow({ where: { id: r.patientId }, include: { user: true } });
  assert.match(p.user.email, /@pacientes\.invalid$/); assert.equal(p.user.passwordHash, '!');
  assert.equal(p.contactEmail, 'rosa@example.com'); assert.equal(p.documentNumber, '12345678');
  assert.ok(await canAccessPatient(a.doctorId, p.id)); assert.ok(!(await canAccessPatient(b.doctorId, p.id)));
  const dup = await createPatient(a, data); assert.ok(!dup.ok && dup.patientId === p.id);
  // Otro profesional no recibe la ficha del primero, aunque coincida el documento
  const other = await createPatient(b, data); assert.ok(other.ok && other.patientId !== p.id);
  // Usar el email de una cuenta existente no vincula ni expone esa cuenta
  const same = await createPatient(a, { firstName: 'Otro', lastName: tag, email: `${tag}-b@test.local` }); assert.ok(same.ok);
  assert.ok(!(await createPatient(a, { firstName: 'X', lastName: '' })).ok);
  assert.ok(!(await updatePatient(b, p.id, data)).ok, 'sólo edita quien la cargó');
  assert.ok((await updatePatient(a, p.id, { ...data, firstName: 'Rosa María' })).ok);
});

test('turno a mano: avisa al email de contacto, no da video sin cuenta y guarda el horario anterior', async () => {
  const a = await makeDoctor('c');
  const r = await createPatient(a, { ...data, documentNumber: '999', email: 'turnos@example.com' }); assert.ok(r.ok);
  const slots = await getAvailableSlots(a.doctorId, AGENDA_DAYS);
  const [first, second] = slots.filter((s) => s.type === 'IN_PERSON');
  const video = slots.find((s) => s.type === 'VIRTUAL')!;
  assert.ok(!(await bookForPatient(a, r.patientId, video.startsAt, { via: 'manual' })).ok);
  const x = await bookForPatient(a, r.patientId, first.startsAt, { via: 'manual', reason: 'Control' }); assert.ok(x.ok);
  assert.ok(!(await rescheduleForDoctor(a, x.appointmentId, video.startsAt, 'manual')).ok);
  assert.ok((await rescheduleForDoctor(a, x.appointmentId, second.startsAt, 'manual')).ok);
  assert.ok((await cancelForDoctor(a, x.appointmentId, 'manual')).ok);
  const mails = await db.emailOutbox.findMany({ where: { refId: { startsWith: x.appointmentId } } });
  assert.equal(mails.length, 3); assert.ok(mails.every((m) => m.toEmail === 'turnos@example.com'));
  assert.ok(mails.every((m) => !m.body.includes('Mis turnos')), 'no manda a una cuenta que no tiene');
  const h = (await appointmentHistory(x.appointmentId)).map((e) => e.text).join(' | ');
  assert.match(h, /Turno creado.*Reprogramado: de .+ a .+Turno cancelado/s);
  // Sin email cargado no se encola nada
  const n = await createPatient(a, { firstName: 'Sin', lastName: `${tag}-mail` }); assert.ok(n.ok);
  const y = await bookForPatient(a, n.patientId, first.startsAt, { via: 'manual' }); assert.ok(y.ok);
  assert.equal(await db.emailOutbox.count({ where: { refId: { startsWith: y.appointmentId } } }), 0);
});
