import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../src/lib/db.ts';
import * as totp from '../src/lib/totp.ts';
import { rateLimitDb } from '../src/lib/rate-limit-db.ts';
import { issueToken, consumeToken } from '../src/modules/auth/email-tokens.ts';
after(async () => { await db.rateBucket.deleteMany({ where: { key: { startsWith: 'test:' } } }); await db.$disconnect(); });

test('TOTP: vector RFC 6238 (SHA-1, secreto ASCII 12345678901234567890)', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // base32 de "12345678901234567890"
  assert.equal(totp.code(secret, Math.floor(59 / 30)), '287082');
  assert.equal(totp.code(secret, Math.floor(1111111109 / 30)), '081804');
});
test('TOTP: acepta ±1 paso, rechaza lejano y replay', () => {
  const sec = totp.newSecret(); const t = Date.now(); const st = totp.stepNow(t);
  assert.equal(totp.verify(sec, totp.code(sec, st), null, t), st);
  assert.equal(totp.verify(sec, totp.code(sec, st - 1), null, t), st - 1);
  assert.equal(totp.verify(sec, totp.code(sec, st - 3), null, t), null);
  assert.equal(totp.verify(sec, totp.code(sec, st), st, t), null); // ya usado
  assert.equal(totp.verify(sec, '12345', null, t), null);
});
test('rate limit en BD: corta al superar el máximo y es por clave', async () => {
  const k = `test:${Date.now()}`; const r: boolean[] = [];
  for (let i = 0; i < 5; i++) r.push(await rateLimitDb(k, 3, 60_000));
  assert.deepEqual(r, [true, true, true, false, false]);
  assert.equal(await rateLimitDb(k + 'b', 3, 60_000), true);
  const par = await Promise.all(Array.from({ length: 10 }, () => rateLimitDb(k + 'c', 4, 60_000)));
  assert.equal(par.filter(Boolean).length, 4); // atómico bajo concurrencia
});
test('tokens: un solo uso, tipo correcto, nuevo invalida al anterior, vencido no sirve', async () => {
  const u = await db.user.findFirstOrThrow({ where: { email: 'paciente@hidoc.demo' } });
  const t1 = await issueToken(u.id, 'RESET', 60_000);
  assert.equal(await consumeToken(t1, 'VERIFY_EMAIL'), null);
  const t2 = await issueToken(u.id, 'RESET', 60_000);
  assert.equal(await consumeToken(t1, 'RESET'), null); // reemplazado
  assert.equal(await consumeToken(t2, 'RESET'), u.id);
  assert.equal(await consumeToken(t2, 'RESET'), null); // un solo uso
  const t3 = await issueToken(u.id, 'RESET', -1000);
  assert.equal(await consumeToken(t3, 'RESET'), null);
  assert.equal(await consumeToken('basura', 'RESET'), null);
  await db.passwordReset.deleteMany({ where: { userId: u.id } });
});
