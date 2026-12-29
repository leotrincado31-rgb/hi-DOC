import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
for (const l of readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
const { db } = await import('../src/lib/db.ts');
const { dbProvider } = await import('../src/lib/storage.ts');
let key = '';
after(async () => { await db.storedFile.deleteMany({ where: { key } }); await db.$disconnect(); });
test('archivos en la base: vuelven idénticos y no aceptan claves inventadas', async () => {
  const data = Buffer.from(Array.from({ length: 70000 }, (_, i) => i % 256));
  key = await dbProvider.put(data, 'pdf');
  assert.ok(data.equals(await dbProvider.get(key)));
  await assert.rejects(dbProvider.get('../../etc/passwd'));
});
