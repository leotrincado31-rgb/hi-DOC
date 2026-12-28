import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const { encryptField, decryptField } = await import('../src/lib/crypto.ts');
const { parseIntent, matchPatients } = await import('../src/modules/assistant/parse.ts');
const { handle, execute } = await import('../src/modules/assistant/engine.ts');
const { bookForPatient, rescheduleForDoctor, cancelForDoctor } = await import('../src/modules/agenda/service.ts');
const { getAvailableSlots } = await import('../src/modules/agenda/slots.ts');
const { DateShifter } = await import('../src/modules/ai/date-shift.ts');
const { rulesSummary, llmSummary } = await import('../src/modules/ai/summary.ts');
const { loadSummaryInput, hasSummaryConsent, setSummaryConsent } = await import('../src/modules/ai/summary-data.ts');
const { grantCallAi, revokeCallAi, appendTranscript } = await import('../src/modules/telemed/ai.ts');

// Lunes 28/12/2026 12:00 en Argentina
const NOW = new Date('2026-12-28T15:00:00Z');

test('pedidos: intención, fecha y hora en español', () => {
  const p = (t: string) => parseIntent(t, NOW);
  assert.deepEqual(p('Agendá a Paula el martes a las 10'), { kind: 'book', date: '2026-12-29', time: 600 });
  assert.deepEqual(p('dame un turno para Julia el martes a la tarde'), { kind: 'book', date: '2026-12-29', part: 'afternoon' });
  assert.deepEqual(p('¿Qué turnos tengo hoy?'), { kind: 'agenda', date: '2026-12-28' });
  assert.deepEqual(p('turnos de la semana'), { kind: 'agenda', days: 7 });
  assert.deepEqual(p('Horarios libres mañana a la mañana'), { kind: 'slots', date: '2026-12-29', part: 'morning' });
  assert.deepEqual(p('huecos el jueves por la mañana'), { kind: 'slots', date: '2026-12-31', part: 'morning' });
  assert.deepEqual(p('Pasá el turno de Paula del martes al viernes a las 3'), { kind: 'reschedule', date: '2027-01-01', time: 900 });
  assert.deepEqual(p('cancelá el turno de Paula del 5 de enero'), { kind: 'cancel', date: '2027-01-05' });
  assert.equal(p('reservar 15/01 11:30 hs para Ana').date, '2027-01-15'); assert.equal(p('el lunes').date, '2027-01-04');
  assert.equal(p('agendar el 31/02 a las 10').date, undefined, 'fecha inexistente');
  assert.deepEqual(p('Avisale a Paula: cancelamos el turno de mañana'), { kind: 'message', text: 'cancelamos el turno de mañana' });
  assert.equal(p('mandale un mensaje a Paula que traiga los estudios').text, 'traiga los estudios');
  assert.equal(p('recetale algo para la tos').kind, 'unknown');
});
test('pacientes: coincidencia por palabra completa, sin adivinar', () => {
  const l = [{ firstName: 'María José', lastName: 'Pérez' }, { firstName: 'María', lastName: 'Gómez' }, { firstName: 'Ana', lastName: 'Lima' }];
  assert.equal(matchPatients('turno para maria perez', l).length, 1);
  assert.equal(matchPatients('turno para María', l).length, 2);
  assert.equal(matchPatients('turno mañana', l).length, 0);
});

// ---------- agenda real en la base ----------
const stamp = Date.now();
const mkUser = (role: 'DOCTOR' | 'PATIENT', firstName: string, lastName: string) => db.user.create({ data: { email: `${role}.${firstName}.${lastName}.${stamp}@test.local`.toLowerCase(), role, firstName, lastName, passwordHash: 'x' } });
const du = await mkUser('DOCTOR', 'Test', 'Medico'), du2 = await mkUser('DOCTOR', 'Otro', 'Medico2');
const mkDoc = (userId: string, n: string) => db.doctor.create({ data: { userId, slug: `t-${n}-${stamp}`, licenseNumber: '1', licenseJurisdiction: 'AR', availability: { create: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startMin: 540, endMin: 780, type: 'IN_PERSON' as const })) } } });
const doc = await mkDoc(du.id, 'a'), other = await mkDoc(du2.id, 'b');
const mkPat = async (f: string, l: string, grant = true) => { const u = await mkUser('PATIENT', f, l); const p = await db.patient.create({ data: { userId: u.id, birthDate: new Date('1980-05-05'), documentNumber: '30123456' } });
  if (grant) await db.patientAccessGrant.create({ data: { patientId: p.id, doctorId: doc.id } }); return { ...p, userId: u.id }; };
const zoe = await mkPat('Zoe', 'Quiroga'), ian = await mkPat('Ian', 'Quiroga'), sin = await mkPat('Sol', 'Ajena', false);
const actor = { uid: du.id, doctorId: doc.id, doctorName: 'Dr/a. Test' };
after(async () => {
  const ids = [doc.id, other.id];
  await db.aiSession.deleteMany({ where: { doctorId: { in: ids } } });
  await db.encounter.deleteMany({ where: { doctorId: { in: ids } } });
  await db.appointment.deleteMany({ where: { doctorId: { in: ids } } });
  await db.patientAccessGrant.deleteMany({ where: { doctorId: { in: ids } } });
  await db.auditLog.deleteMany({ where: { userId: { in: [du.id, du2.id, zoe.userId] } } });
  await db.user.deleteMany({ where: { email: { endsWith: `.${stamp}@test.local` } } });
  await db.$disconnect();
});

test('asistente: propone sin tocar nada; recién al confirmar agenda, reprograma y cancela', async () => {
  const slots = await getAvailableSlots(doc.id, 14);
  let r = await handle(actor, { text: 'agendá a Quiroga' });
  assert.equal(r.choices?.length, 2, 'dos pacientes con el mismo apellido: pregunta');
  r = await handle(actor, { pending: r.choices!.find((c) => c.label.startsWith('Zoe'))!.pending });
  assert.ok(r.choices?.length, 'ofrece horarios'); r = await handle(actor, { pending: r.choices![0].pending });
  assert.equal(r.proposal?.action.type, 'book'); assert.equal(await db.appointment.count({ where: { doctorId: doc.id } }), 0, 'proponer no escribe');
  assert.equal((await execute(actor, r.proposal!.action)).ok, true);
  const a = await db.appointment.findFirstOrThrow({ where: { doctorId: doc.id } });
  assert.equal(a.startsAt.getTime(), slots[0].startsAt.getTime());
  assert.equal((await execute(actor, r.proposal!.action)).ok, false, 'repetir la confirmación no duplica');

  const target = (await getAvailableSlots(doc.id, 14))[6];
  const day = new Date(target.startsAt.getTime() - 3 * 3600_000).toISOString();
  r = await handle(actor, { text: `pasá el turno de Zoe al ${day.slice(0, 10)} a las ${day.slice(11, 16)}` });
  assert.deepEqual(r.proposal?.action, { type: 'reschedule', appointmentId: a.id, startsAt: target.startsAt.toISOString() });
  assert.equal((await execute(actor, r.proposal!.action)).ok, true);
  assert.equal((await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).startsAt.getTime(), target.startsAt.getTime());
  assert.ok(await db.emailOutbox.findFirst({ where: { kind: 'APPT_RESCHEDULE', refId: { startsWith: a.id } } }), 'avisa el cambio');

  r = await handle(actor, { text: 'cancelá el turno de Zoe' });
  assert.equal(r.proposal?.danger, true); assert.equal((await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).status, 'SCHEDULED');
  assert.equal((await execute(actor, r.proposal!.action)).ok, true);
  assert.equal((await db.appointment.findUniqueOrThrow({ where: { id: a.id } })).status, 'CANCELLED_BY_DOCTOR');
});

test('asistente: no accede a pacientes ni turnos ajenos', async () => {
  const [s1, s2] = await getAvailableSlots(doc.id, 14);
  assert.match((await handle(actor, { text: 'agendá a Sol Ajena mañana' })).reply, /Decime el nombre|No encontré/);
  assert.equal((await execute(actor, { type: 'book', patientId: sin.id, startsAt: s1.startsAt.toISOString() })).ok, false);
  assert.equal((await execute(actor, { type: 'message', patientId: sin.id, text: 'hola' })).ok, false);
  assert.match((await handle(actor, { pending: { kind: 'history', patientId: sin.id } })).reply, /autorizaron/);
  const b = await bookForPatient(actor, ian.id, s1.startsAt); assert.ok(b.ok);
  const intruder = { uid: du2.id, doctorId: other.id };
  assert.equal((await cancelForDoctor(intruder, b.ok ? b.appointmentId : '')).ok, false);
  assert.equal((await rescheduleForDoctor(intruder, b.ok ? b.appointmentId : '', s2.startsAt)).ok, false);
  assert.equal((await bookForPatient(actor, zoe.id, s1.startsAt)).ok, false, 'horario ocupado');
  assert.equal((await bookForPatient(actor, zoe.id, new Date(s2.startsAt.getTime() + 60_000))).ok, false, 'fuera de la grilla');
});

test('asistente: mensaje sin servicio de email no se da por enviado; la IA no recibe nombres', async () => {
  const r = await handle(actor, { text: 'avisale a Zoe: traé los estudios' });
  assert.equal(r.proposal?.action.type, 'message');
  const x = await execute(actor, r.proposal!.action); assert.equal(x.ok, false); assert.match(x.reply, /NO se envió/);
  let sent = '';
  const llm = { id: 'spy', complete: async (o: { messages: { content: string }[] }) => { sent = o.messages[1].content; return { text: '{"kind":"agenda","date":"2026-12-29"}', tokensIn: 1, tokensOut: 1, model: 'm' }; } };
  const u = await handle(actor, { text: 'contame cómo viene lo de Zoe Quiroga el martes' }, { llm: llm as never, now: NOW });
  assert.ok(sent.length > 0 && !/Zoe|Quiroga/i.test(sent), sent); assert.ok(u.reply);
});

// ---------- resumen ----------
test('fechas: se corren antes de la IA, se restauran y una inventada se descarta', () => {
  const s = new DateShifter(-100);
  const out = s.hide('Control 12/03/2025, lab 2025-04-01, cirugía en marzo de 2010. TA 120/80. DNI 30.123.456, Zoe', ['Zoe']);
  assert.ok(!/2025-04-01|12\/03\/2025|marzo de 2010|30\.123|Zoe/.test(out), out); assert.match(out, /2024-12-02/); assert.match(out, /120\/80/);
  const k = out.match(/\d{4}-\d{2}-\d{2}/g)!;
  assert.equal(s.restore(`Control el ${k[0]}`), 'Control el 12/03/2025');
  assert.equal(s.restore('Control el 2001-01-01'), null);
});

async function seedHistory() {
  const mk = (doctorId: string, when: string, dx: string, status: 'SIGNED' | 'DRAFT' = 'SIGNED', reason = 'Control') => db.encounter.create({ data: { patientId: zoe.id, doctorId, status, startedAt: new Date(when), reasonEnc: encryptField(reason), planEnc: encryptField('Seguir igual'), diagnoses: { create: [{ label: dx }] } } });
  await mk(doc.id, '2024-02-10T12:00:00Z', 'Hipertensión'); await mk(doc.id, '2026-11-10T12:00:00Z', 'Hipertensión', 'SIGNED', 'Cefalea de Zoe Quiroga, DNI 30123456');
  await mk(other.id, '2026-10-01T12:00:00Z', 'Asma', 'SIGNED', 'SECRETO-AJENO'); await mk(doc.id, '2026-12-01T12:00:00Z', 'Borrador', 'DRAFT');
}

test('resumen: período, sólo firmadas, contenido ajeno reservado y sin identificadores hacia la IA', async () => {
  await seedHistory();
  const all = await loadSummaryInput(doc.id, zoe.id, 'all', NOW);
  assert.equal(all.records.length, 3, 'el borrador no entra');
  assert.equal((await loadSummaryInput(doc.id, zoe.id, 'year', NOW)).records.length, 2);
  assert.equal((await loadSummaryInput(doc.id, zoe.id, 'last', NOW)).records.length, 1);
  assert.ok(!JSON.stringify(all).includes('SECRETO-AJENO'));
  const r = rulesSummary(all);
  assert.match(r.sections.diagnoses.join('|'), /Hipertensión \(2 registros/); assert.match(r.sections.timeline[0], /10\/02\/2024/);
  assert.match(r.sections.attention.join(' '), /alergias/);
  let sent = '';
  const llm = { id: 'fake', complete: async (o: { messages: { content: string }[] }) => { sent = o.messages[1].content; const date = JSON.parse(sent).registros[0].fecha;
    return { text: JSON.stringify({ diagnoses: ['Hipertensión'], timeline: [`${date}: control`, '1999-01-01: inventado'] }), tokensIn: 5, tokensOut: 5, model: 'm' }; } };
  const x = await llmSummary(llm as never, all);
  assert.ok(!/Zoe|Quiroga|30123456|2024-02-10|2026-11-10/.test(sent), sent);
  assert.deepEqual(x.sections.timeline, ['10/02/2024: control']); assert.equal(x.discarded, 1);
});

test('resumen: el consentimiento es por médico y se puede retirar', async () => {
  assert.equal(await hasSummaryConsent(zoe.userId, du.id), false);
  await setSummaryConsent(zoe.userId, du.id, true);
  assert.equal(await hasSummaryConsent(zoe.userId, du.id), true); assert.equal(await hasSummaryConsent(zoe.userId, du2.id), false);
  await new Promise((r) => setTimeout(r, 5)); await setSummaryConsent(zoe.userId, du.id, false);
  assert.equal(await hasSummaryConsent(zoe.userId, du.id), false);
});

test('videoconsulta: sólo transcribe con permiso del paciente; al retirarlo se borra', async () => {
  const slot = (await getAvailableSlots(doc.id, 14))[3];
  const a = await db.appointment.create({ data: { doctorId: doc.id, patientId: ian.id, startsAt: slot.startsAt, endsAt: slot.endsAt, type: 'VIRTUAL', callStartedAt: new Date() } });
  assert.equal(await grantCallAi(a, ian.userId), false, 'sin pedido del médico no hay permiso');
  assert.equal(await appendTranscript(a.id, 'Dr: hola'), 'revoked');
  await db.appointment.update({ where: { id: a.id }, data: { callAi: 'REQUESTED' } });
  assert.equal(await grantCallAi(a, ian.userId), true);
  await Promise.all([appendTranscript(a.id, 'Dr: uno'), appendTranscript(a.id, 'Paciente: dos'), appendTranscript(a.id, 'Dr: tres')]);
  const get = () => db.aiSession.findFirstOrThrow({ where: { encounter: { appointmentId: a.id } } });
  const t = decryptField((await get()).transcriptEnc); for (const w of ['uno', 'dos', 'tres']) assert.ok(t.includes(w), 'no se pierden tramos simultáneos');
  await revokeCallAi(a, ian.userId);
  const s = await get(); assert.equal(s.transcriptEnc, null); assert.equal(s.audioConsent, false);
  assert.equal(await appendTranscript(a.id, 'Dr: cuatro'), 'revoked');
});
