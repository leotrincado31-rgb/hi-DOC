import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const crypto = await import('../src/lib/crypto.ts');
const { rotate } = await import('../scripts/rotate-keys.ts');
const { loadKmsKeys } = await import('../src/lib/kms.ts');
const ONLY = { model: 'user', id: '' };
const K1 = 'a'.repeat(64), K2 = 'b'.repeat(64), K3 = 'c'.repeat(64);
const saved = { k: process.env.FIELD_ENCRYPTION_KEY, ks: process.env.FIELD_ENCRYPTION_KEYS, kms: process.env.FIELD_ENCRYPTION_KEYS_KMS };
const u = await db.user.findFirstOrThrow({ where: { email: 'paciente@hidoc.demo' } });
ONLY.id = u.id;
after(async () => { Object.assign(process.env, saved); for (const k of Object.keys(saved) as (keyof typeof saved)[]) if (saved[k] === undefined) delete process.env[{ k: 'FIELD_ENCRYPTION_KEY', ks: 'FIELD_ENCRYPTION_KEYS', kms: 'FIELD_ENCRYPTION_KEYS_KMS' }[k]]; await db.user.update({ where: { id: u.id }, data: { totpSecretEnc: null } }); await db.$disconnect(); });

test('llavero: cifra con la activa, descifra con las viejas, falla si falta la clave', () => {
  delete process.env.FIELD_ENCRYPTION_KEY; process.env.FIELD_ENCRYPTION_KEYS = `old:${K1}`;
  const a = crypto.encryptField('dato viejo')!; assert.ok(a.startsWith('old:'));
  process.env.FIELD_ENCRYPTION_KEYS = `new:${K2},old:${K1}`;
  const b = crypto.encryptField('dato nuevo')!; assert.ok(b.startsWith('new:'));
  assert.equal(crypto.decryptField(a), 'dato viejo'); assert.equal(crypto.decryptField(b), 'dato nuevo');
  process.env.FIELD_ENCRYPTION_KEYS = `new:${K2}`;
  assert.throws(() => crypto.decryptField(a), /no disponible/);
  const parts = b.split(':'); parts[3] = (parts[3][0] === 'A' ? 'B' : 'A') + parts[3].slice(1);
  assert.throws(() => crypto.decryptField(parts.join(':')));
});
test('modo legado FIELD_ENCRYPTION_KEY sigue funcionando (id v1)', () => {
  delete process.env.FIELD_ENCRYPTION_KEYS; process.env.FIELD_ENCRYPTION_KEY = K1;
  const c = crypto.encryptField('x')!; assert.ok(c.startsWith('v1:')); assert.equal(crypto.decryptField(c), 'x');
  process.env.FIELD_ENCRYPTION_KEYS = `new:${K2}`; assert.equal(crypto.decryptField(c), 'x'); // v1 sigue siendo leíble
});
test('rotación: simulacro no cambia nada; --apply re-cifra, es idempotente y los datos siguen legibles', async () => {
  delete process.env.FIELD_ENCRYPTION_KEY; process.env.FIELD_ENCRYPTION_KEYS = `old:${K1}`;
  await db.user.update({ where: { id: u.id }, data: { totpSecretEnc: crypto.encryptField('SECRETO-ROTAR') } });
  process.env.FIELD_ENCRYPTION_KEYS = `new:${K2},old:${K1}`;
  const dry = await rotate(db, false, ONLY); assert.ok(dry.stats.user.pending >= 1);
  assert.ok((await db.user.findUniqueOrThrow({ where: { id: u.id } })).totpSecretEnc!.startsWith('old:'));
  await rotate(db, true, ONLY);
  const after1 = (await db.user.findUniqueOrThrow({ where: { id: u.id } })).totpSecretEnc!;
  assert.ok(after1.startsWith('new:')); 
  process.env.FIELD_ENCRYPTION_KEYS = `new:${K2}`; // ya se puede retirar la vieja
  assert.equal(crypto.decryptField(after1), 'SECRETO-ROTAR');
  assert.equal((await rotate(db, true, ONLY)).stats.user.pending, 0);
});
test('KMS: desenvuelve claves al arrancar (servidor KMS simulado) y rota con ellas', async () => {
  const wrapped = new Map([['W1', Buffer.alloc(32, 7)], ['W2', Buffer.alloc(32, 9)]]);
  const seen: string[] = [];
  const srv = createServer(async (rq, rs) => { const ch: Buffer[] = []; for await (const c of rq) ch.push(c as Buffer);
    seen.push(String(rq.headers['x-amz-target'])); const blob = Buffer.from(JSON.parse(Buffer.concat(ch).toString()).CiphertextBlob, 'base64').toString();
    rs.writeHead(200, { 'content-type': 'application/x-amz-json-1.1' }); rs.end(JSON.stringify({ Plaintext: wrapped.get(blob)!.toString('base64'), KeyId: 'k' })); });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { KMS_ENDPOINT: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, AWS_ACCESS_KEY_ID: 'x', AWS_SECRET_ACCESS_KEY: 'y', AWS_REGION: 'sa-east-1' });
  delete process.env.FIELD_ENCRYPTION_KEYS; delete process.env.FIELD_ENCRYPTION_KEY;
  process.env.FIELD_ENCRYPTION_KEYS_KMS = `kms2:${Buffer.from('W2').toString('base64')},kms1:${Buffer.from('W1').toString('base64')}`;
  assert.equal(await loadKmsKeys(), 2); assert.ok(seen.every((t) => t.endsWith('.Decrypt')));
  assert.equal(crypto.activeKeyId(), 'kms2'); const c = crypto.encryptField('con kms')!; assert.ok(c.startsWith('kms2:')); assert.equal(crypto.decryptField(c), 'con kms');
  srv.close();
  crypto.setKmsKeys([]); // limpiar
});
