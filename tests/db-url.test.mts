import { test } from 'node:test';
import assert from 'node:assert/strict';
const { runtimeDbUrl } = await import('../src/lib/db-url.ts');
test('conexión en Vercel: pasa al modo compartido de Supabase sin tocar la clave ni otras bases', () => {
  const s = 'postgresql://postgres.abc:cl%40ve%2Frara@aws-0-sa-east-1.pooler.supabase.com:5432/postgres';
  const u = new URL(runtimeDbUrl(s, true)!);
  assert.equal(u.port, '6543'); assert.equal(u.password, 'cl%40ve%2Frara'); assert.equal(u.pathname, '/postgres');
  assert.equal(u.searchParams.get('pgbouncer'), 'true');
  assert.equal(runtimeDbUrl(s, false), s);
  const otra = 'postgresql://a:b@db.example.com:5432/x'; assert.equal(runtimeDbUrl(otra, true), otra);
  assert.equal(runtimeDbUrl(undefined, true), undefined);
});
