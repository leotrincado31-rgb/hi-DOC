import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const { inviteSecretary, revokeSecretary, activateSecretary } = await import('../src/modules/staff/service.ts');
const { findSecretary } = await import('../src/modules/staff/access.ts');
const { parseCsv, decodeCsv, mapHeader, parseDate } = await import('../src/modules/patients/csv.ts');
const { importPatients } = await import('../src/modules/patients/import.ts');
const { collect, setFee, voidCollection } = await import('../src/modules/collections/service.ts');
const { createPatient } = await import('../src/modules/patients/service.ts');
const { rescheduleByPatient, PATIENT_DAYS } = await import('../src/modules/agenda/service.ts');
const { getAvailableSlots } = await import('../src/modules/agenda/slots.ts');

const tag = `eq${Date.now()}`;
const users: string[] = [];
const mail = (n: string) => `${tag}-${n}@test.local`;
async function makeDoctor(n: string) {
  const u = await db.user.create({ data: { email: mail(n), passwordHash: '!', role: 'DOCTOR', firstName: 'Doc', lastName: n, emailVerified: true,
    doctor: { create: { slug: `${tag}-${n}`, licenseNumber: 'MP-1', licenseJurisdiction: 'San Juan', slotMinutes: 30, availability: { create: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startMin: 540, endMin: 720, type: 'IN_PERSON' as const })) } } } }, include: { doctor: true } });
  users.push(u.id);
  return { uid: u.id, doctorId: u.doctor!.id };
}
after(async () => {
  const ids = (await db.doctor.findMany({ where: { userId: { in: users } }, select: { id: true } })).map((d) => d.id);
  await db.collection.deleteMany({ where: { appointment: { doctorId: { in: ids } } } });
  await db.appointment.deleteMany({ where: { doctorId: { in: ids } } });
  const more = await db.user.findMany({ where: { OR: [{ patient: { createdByDoctorId: { in: ids } } }, { secretary: { doctorId: { in: ids } } }, { email: { startsWith: tag } }] }, select: { id: true } });
  const all = [...new Set([...users, ...more.map((u) => u.id)])];
  await db.auditLog.deleteMany({ where: { userId: { in: all } } });
  await db.user.deleteMany({ where: { id: { in: all } } });
  await db.$disconnect();
});

test('secretaría: invitación de un solo uso, sin tomar cuentas ajenas y con baja inmediata', async () => {
  const a = await makeDoctor('a'), b = await makeDoctor('b');
  const person = { firstName: 'Sol', lastName: 'Ruiz', email: mail('sec') };
  assert.ok(!(await inviteSecretary(a, { ...person, email: mail('b') })).ok, 'email de otra cuenta');
  const r = await inviteSecretary(a, person); assert.ok(r.ok);
  assert.ok(!(await inviteSecretary(b, person)).ok, 'secretaría de otro profesional');
  const u = await db.user.findUniqueOrThrow({ where: { email: person.email } });
  assert.equal(u.role, 'SECRETARY'); assert.equal(u.passwordHash, '!');
  assert.equal((await db.doctor.findUnique({ where: { userId: u.id } })), null);
  assert.ok(await activateSecretary(r.token, 'Clave-segura-123'));
  assert.ok(!(await activateSecretary(r.token, 'Otra-clave-1234')), 'un solo uso');
  const s = (await findSecretary(u.id))!; assert.equal(s.doctorId, a.doctorId); assert.ok(s.acceptedAt);
  assert.ok(!(await revokeSecretary(b, s.id)), 'no la puede quitar otro');
  const again = await inviteSecretary(a, person); assert.ok(again.ok);
  assert.equal((await db.user.findUniqueOrThrow({ where: { id: u.id } })).passwordHash, '!', 'volver a invitar anula la clave');
  assert.ok(await revokeSecretary(a, s.id));
  assert.equal(await findSecretary(u.id), null);
  assert.ok(!(await activateSecretary(again.token, 'Clave-segura-123')), 'el enlace pendiente muere con la baja');
});

test('secretaría: cobra, pero no anula ni cambia el valor', async () => {
  const a = await makeDoctor('c'); const sec = { uid: a.uid, doctorId: a.doctorId, secretary: true };
  const p = await createPatient(sec, { firstName: 'Caja', lastName: tag }); assert.ok(p.ok);
  const [slot] = await getAvailableSlots(a.doctorId, 10);
  const { id } = await db.appointment.create({ data: { doctorId: a.doctorId, patientId: p.patientId, startsAt: slot.startsAt, endsAt: slot.endsAt, type: slot.type } });
  assert.ok((await collect(sec, id, { amount: 10, method: 'CASH', fee: 50 })).ok);
  assert.ok((await collect(sec, id, { amount: 10, method: 'CASH', fee: 5 })).ok);
  assert.equal((await db.appointment.findUniqueOrThrow({ where: { id } })).fee, 50, 'no cambia el valor ya cargado');
  assert.ok(!(await setFee(sec, id, 100)).ok);
  const c = await db.collection.findFirstOrThrow({ where: { appointmentId: id } });
  assert.ok(!(await voidCollection(sec, c.id, 'porque sí')).ok);
});

test('las pantallas y rutas clínicas no admiten a la secretaría', () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  for (const f of [...walk('src/app/secretaria'), ...walk('src/modules/staff'), ...walk('src/components/staff')]) {
    const s = readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /decryptField|modules\/ai|encounter|medicalDocument|generatedDocument|patientAllergy|patientMedication/, f);
  }
  for (const f of ['src/modules/ai/access.ts', 'src/modules/ai/doctor-context.ts']) assert.match(readFileSync(f, 'utf8'), /s\.role !== 'DOCTOR'/, f);
});

test('paciente: reprograma su turno y sólo el suyo', async () => {
  const a = await makeDoctor('d');
  const mk = async (n: string) => (await db.user.create({ data: { email: mail(n), passwordHash: '!', role: 'PATIENT', firstName: n, lastName: tag, patient: { create: {} } }, include: { patient: true } }));
  const me = await mk('yo'), other = await mk('otro');
  const [s1, s2, s3] = await getAvailableSlots(a.doctorId, PATIENT_DAYS);
  const appt = await db.appointment.create({ data: { doctorId: a.doctorId, patientId: me.patient!.id, startsAt: s1.startsAt, endsAt: s1.endsAt, type: s1.type, status: 'CONFIRMED' } });
  await db.appointment.create({ data: { doctorId: a.doctorId, patientId: other.patient!.id, startsAt: s2.startsAt, endsAt: s2.endsAt, type: s2.type } });
  assert.ok(!(await rescheduleByPatient(other.id, appt.id, s3.startsAt)).ok, 'turno ajeno');
  assert.ok(!(await rescheduleByPatient(me.id, appt.id, s2.startsAt)).ok, 'horario ocupado');
  assert.ok((await rescheduleByPatient(me.id, appt.id, s3.startsAt)).ok);
  const x = await db.appointment.findUniqueOrThrow({ where: { id: appt.id } });
  assert.equal(x.startsAt.getTime(), s3.startsAt.getTime()); assert.equal(x.status, 'SCHEDULED');
  const sent = await db.emailOutbox.findMany({ where: { refId: { startsWith: `${appt.id}:` } } });
  assert.deepEqual(sent.map((m) => m.kind).sort(), ['APPT_RESCHEDULE', 'APPT_RESCHEDULE_DR']);
  await db.emailOutbox.deleteMany({ where: { refId: { startsWith: appt.id } } });
});

test('planilla: separador, comillas, tildes de Excel, fechas y repetidos', async () => {
  assert.deepEqual(parseCsv('a;b\r\n"Pérez; Juan";"dice ""hola"""\r\n'), [['a', 'b'], ['Pérez; Juan', 'dice "hola"']]);
  assert.equal(decodeCsv(new Uint8Array([0x50, 0xe9, 0x72])), 'Pér');
  assert.deepEqual(mapHeader(['APELLIDO', 'Nombre', 'Nº', 'Teléfono', 'Fecha de Nacimiento']), { lastName: 0, firstName: 1, phone: 3, birthDate: 4 });
  assert.equal(parseDate('5/3/1980'), '1980-03-05'); assert.equal(parseDate('31/02/1980'), null); assert.equal(parseDate(''), '');
  const a = await makeDoctor('e');
  const csv = `Nombre;Apellido;DNI;Fecha de nacimiento;Email\nAna;${tag};30.111.222;01/02/1990;ana@example.com\nAna;${tag};30111222;;\nLuis;${tag};;31/02/1980;\nEva;${tag};;;no-es-email\nIvo;${tag};;;\n`;
  const dry = await importPatients(a, csv, true); assert.ok(!('error' in dry));
  assert.deepEqual([dry.total, dry.created, dry.duplicates.length, dry.errors.length], [5, 2, 1, 2]);
  assert.equal(await db.patient.count({ where: { createdByDoctorId: a.doctorId } }), 0, 'revisar no crea nada');
  const real = await importPatients(a, csv, false); assert.ok(!('error' in real) && real.created === 2);
  const twice = await importPatients(a, csv, false); assert.ok(!('error' in twice) && twice.created === 0 && twice.duplicates.length === 3, 'reimportar no duplica');
  assert.ok('error' in (await importPatients(a, 'x;y\n1;2', true)));
});
