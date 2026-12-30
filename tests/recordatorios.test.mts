import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
delete process.env.RESEND_API_KEY;
const { db } = await import('../src/lib/db.ts');
const { waNumber, reminderText, waLink } = await import('../src/modules/agenda/whatsapp.ts');
const { sendReminders, tomorrow } = await import('../src/modules/agenda/reminders.ts');
const tag = `rec${Date.now()}`; const users: string[] = []; let doctorId = '';
after(async () => {
  const ids = (await db.appointment.findMany({ where: { doctorId }, select: { id: true } })).map((a) => a.id);
  for (const id of ids) await db.emailOutbox.deleteMany({ where: { refId: { startsWith: id } } });
  await db.appointment.deleteMany({ where: { doctorId } }); await db.user.deleteMany({ where: { id: { in: users } } }); await db.$disconnect();
});

test('whatsapp: normaliza celulares argentinos y rechaza los incompletos', () => {
  for (const p of ['264 412 3456', '0264 15 412-3456', '+54 9 264 412 3456', '+542644123456', '5492644123456', '0054 9 264 4123456']) assert.equal(waNumber(p), '5492644123456', p);
  assert.equal(waNumber('011 15 5555-1234'), '5491155551234'); assert.equal(waNumber('02966 15 412345'), '5492966412345');
  assert.equal(waNumber('+56 9 8765 4321'), '56987654321');
  for (const p of ['', null, '4123456', '154123456']) assert.equal(waNumber(p), null, String(p));
  const t = reminderText({ firstName: 'Ana', doctorName: 'Dr/a. X', startsAt: new Date('2027-01-05T13:30:00Z'), virtual: false, address: 'Calle 1 & 2' });
  assert.match(t, /martes.*5 de enero.*10:30/); assert.ok(waLink('549', t).includes('%26'));
});

test('recordatorio por email: turnos de mañana, uno por horario y no de madrugada', async () => {
  const mk = async (role: 'DOCTOR' | 'PATIENT') => { const u = await db.user.create({ data: { email: `${tag}${role}@test.local`, passwordHash: '!', role, firstName: 'N', lastName: tag, ...(role === 'DOCTOR' ? { doctor: { create: { slug: tag, licenseNumber: '1', licenseJurisdiction: 'SJ', whatsapp: '5492644123456' } } } : { patient: { create: {} } }) }, include: { doctor: true, patient: true } }); users.push(u.id); return u; };
  const d = (await mk('DOCTOR')).doctor!, p = (await mk('PATIENT')).patient!; doctorId = d.id;
  const now = new Date('2031-03-10T13:00:00Z'); const { from, to } = tomorrow(now); // 10:00 en Argentina
  assert.equal(from.toISOString(), '2031-03-11T03:00:00.000Z');
  const appt = (at: Date, status: 'SCHEDULED' | 'CANCELLED_BY_PATIENT' = 'SCHEDULED') => db.appointment.create({ data: { doctorId, patientId: p.id, startsAt: at, endsAt: new Date(at.getTime() + 18e5), type: 'IN_PERSON', status, reason: 'motivo secreto' } });
  const a = await appt(new Date(from.getTime() + 8 * 36e5)); await appt(new Date(from.getTime() - 36e5)); await appt(to); await appt(new Date(from.getTime() + 12 * 36e5), 'CANCELLED_BY_PATIENT');
  const mails = () => db.emailOutbox.findMany({ where: { kind: 'APPT_REMINDER', refId: { startsWith: a.id } } });
  assert.equal(await sendReminders(new Date('2031-03-10T06:00:00Z'), doctorId), 0, 'a las 3 de la mañana no');
  assert.equal(await sendReminders(now, doctorId), 1); await sendReminders(now, doctorId);
  assert.equal((await mails()).length, 1); assert.match((await mails())[0].body, /wa\.me\/5492644123456/); assert.doesNotMatch((await mails())[0].body, /secreto/);
  const later = new Date(a.startsAt.getTime() + 2 * 36e5); await db.appointment.update({ where: { id: a.id }, data: { startsAt: later, endsAt: new Date(later.getTime() + 18e5) } });
  await sendReminders(now, doctorId); assert.equal((await mails()).length, 2, 'si cambió de horario se avisa el nuevo');
});
