import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const { consentsFrom } = await import('../src/modules/legal/consents.ts');
const { DOCTOR_DECLARATIONS } = await import('../src/modules/legal/documents.ts');
const { phoneSchema } = await import('../src/modules/auth/phone.ts');
const { runRetention } = await import('../src/modules/ops/retention.ts');
after(() => db.$disconnect());
const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

test('paciente: exige términos Y consentimiento de datos de salud por separado', () => {
  assert.ok('error' in (consentsFrom('PATIENT', fd({})) as object));
  assert.ok('error' in (consentsFrom('PATIENT', fd({ acceptTerms: 'on' })) as object));
  assert.deepEqual(consentsFrom('PATIENT', fd({ acceptTerms: 'on', acceptHealth: 'on' })), ['TERMS', 'HEALTH_DATA']);
});
test('médico: exige contrato y TODAS las declaraciones juradas', () => {
  const all = Object.fromEntries(DOCTOR_DECLARATIONS.map(([k]) => [`decl_${k}`, 'on']));
  assert.ok('error' in (consentsFrom('DOCTOR', fd({ ...all })) as object));
  assert.ok('error' in (consentsFrom('DOCTOR', fd({ acceptContract: 'on' })) as object));
  const faltaUna = { ...all }; delete faltaUna[`decl_${DOCTOR_DECLARATIONS[0][0]}`];
  assert.ok('error' in (consentsFrom('DOCTOR', fd({ acceptContract: 'on', ...faltaUna })) as object));
  assert.deepEqual(consentsFrom('DOCTOR', fd({ acceptContract: 'on', ...all })), ['DOCTOR_CONTRACT', 'DOCTOR_DECLARATION']);
});
test('teléfono: normaliza y valida', () => {
  assert.equal(phoneSchema.parse('+54 (11) 5555-0000'), '+541155550000');
  for (const bad of ['', '123', 'abc', '+54 11 55', '1'.repeat(16)]) assert.equal(phoneSchema.safeParse(bad).success, false);
});
test('retención: purga datos técnicos viejos y NO toca historia clínica ni auditoría', async () => {
  const before = { enc: await db.encounter.count(), audit: await db.auditLog.count() };
  const old = new Date(Date.now() - 200 * 86_400_000);
  const m = await db.emailOutbox.create({ data: { kind: 'TEST_RET', refId: `r${Date.now()}`, toEmail: 'x@example.com', subject: 's', body: 'b', createdAt: old } });
  const fresh = await db.emailOutbox.create({ data: { kind: 'TEST_RET', refId: `f${Date.now()}`, toEmail: 'x@example.com', subject: 's', body: 'b' } });
  const r = await runRetention(); assert.ok(r.emails >= 1);
  assert.equal(await db.emailOutbox.findUnique({ where: { id: m.id } }), null);
  assert.ok(await db.emailOutbox.findUnique({ where: { id: fresh.id } }));
  await db.emailOutbox.delete({ where: { id: fresh.id } });
  assert.equal(await db.encounter.count(), before.enc); assert.ok((await db.auditLog.count()) >= before.audit);
});
