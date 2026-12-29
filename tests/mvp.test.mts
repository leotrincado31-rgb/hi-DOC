import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
delete process.env.RESEND_API_KEY;
const { db } = await import('../src/lib/db.ts');
const { findPII } = await import('../src/modules/reviews/pii.ts');
const { notifyAppointment } = await import('../src/modules/agenda/notify.ts');
const { renderPdf } = await import('../src/modules/documents/pdf.ts');
const { inWindow } = await import('../src/modules/telemed/access.ts');
const { checkFile } = await import('../src/lib/storage.ts');

test('opiniones: bloquea emails, links y teléfonos; permite texto normal', () => {
  assert.ok(findPII('escribime a juan@mail.com'));
  assert.ok(findPII('mirá www.sitio.com'));
  assert.ok(findPII('llamame 11 5555 1234'));
  assert.equal(findPII('Excelente trato, muy puntual'), null);
});
test('emails: se registran una sola vez y sin proveedor quedan NOT_CONFIGURED (no se simula el envío)', async () => {
  const a = await db.appointment.findFirstOrThrow({ where: { status: { not: 'CANCELLED_BY_PATIENT' }, patient: { createdByDoctorId: null } } });
  await db.emailOutbox.deleteMany({ where: { refId: a.id } });
  await notifyAppointment(a.id, 'APPT_CONFIRM'); await notifyAppointment(a.id, 'APPT_CONFIRM');
  const rows = await db.emailOutbox.findMany({ where: { refId: a.id } });
  assert.equal(rows.length, 2); // paciente + médico, sin duplicados
  assert.ok(rows.every((r) => r.status === 'NOT_CONFIGURED'));
  assert.ok(rows.every((r) => !/diagn|motivo/i.test(r.body)), 'sin contenido clínico');
});
test('PDF válido con acentos, caracteres raros y texto largo (multipágina)', async () => {
  const bytes = await renderPdf({ title: 'Certificado médico', doctorName: 'Dr. Ñandú', license: 'MN 1', patientName: 'Paula Pérez', issuedAt: new Date(), sections: [['DETALLE', 'Descripción ✓ 😀 '.repeat(400)]], verifyCode: 'ABC' });
  assert.equal(Buffer.from(bytes).subarray(0, 5).toString(), '%PDF-'); assert.ok(bytes.length > 1500);
});
test('ventana de videoconsulta: 15 min antes hasta 60 min después', () => {
  const s = new Date('2026-01-01T12:00:00Z'), e = new Date('2026-01-01T12:30:00Z');
  assert.ok(!inWindow({ startsAt: s, endsAt: e }, new Date('2026-01-01T11:40:00Z')));
  assert.ok(inWindow({ startsAt: s, endsAt: e }, new Date('2026-01-01T11:50:00Z')));
  assert.ok(inWindow({ startsAt: s, endsAt: e }, new Date('2026-01-01T13:20:00Z')));
  assert.ok(!inWindow({ startsAt: s, endsAt: e }, new Date('2026-01-01T13:40:00Z')));
});
test('archivos: rechaza ejecutables disfrazados y acepta PNG real', () => {
  assert.ok('error' in checkFile(Buffer.from('MZ\x90\x00 malware'), 'image/png'));
  assert.ok('error' in checkFile(Buffer.from('x'), 'application/x-msdownload'));
  assert.ok('ext' in checkFile(Buffer.from('89504e470d0a1a0a00', 'hex'), 'image/png'));
});
test.after(() => db.$disconnect());
