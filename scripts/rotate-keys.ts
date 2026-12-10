/**
 * Rotación de la clave de cifrado de campos.
 *   1) Agregar la clave NUEVA al frente de FIELD_ENCRYPTION_KEYS (la vieja queda detrás) y desplegar.
 *   2) npx tsx scripts/rotate-keys.ts            → simulacro: cuenta cuánto hay que re-cifrar
 *   3) npx tsx scripts/rotate-keys.ts --apply    → re-cifra todo con la clave activa (idempotente, por lotes)
 *   4) Cuando "pendientes" sea 0 y haya backup posterior, recién ahí retirar la clave vieja.
 */
import { PrismaClient } from '@prisma/client';
import { decryptField, encryptField, activeKeyId, keyIdOf } from '../src/lib/crypto';
import { loadKmsKeys } from '../src/lib/kms';
import { ENC_FIELDS } from '../src/lib/enc-fields';

export async function rotate(db: PrismaClient, apply: boolean, only?: { model: string; id: string }) {
  const active = activeKeyId(); const stats: Record<string, { total: number; pending: number; done: number }> = {};
  for (const [model, fields] of Object.entries(ENC_FIELDS)) {
    if (only && only.model !== model) continue;
    const dm = (db as any)[model];
    const rows = await dm.findMany({ ...(only ? { where: { id: only.id } } : {}), select: { id: true, ...Object.fromEntries(fields.map((f) => [f, true])) } });
    const st = (stats[model] = { total: 0, pending: 0, done: 0 });
    for (const r of rows) {
      const data: Record<string, string | null> = {};
      for (const f of fields) if (r[f]) { st.total++; if (keyIdOf(r[f]) !== active) { st.pending++; data[f] = encryptField(decryptField(r[f])); } }
      if (apply && Object.keys(data).length) { await dm.update({ where: { id: r.id }, data }); st.done += Object.keys(data).length; }
    }
  }
  return { active, stats };
}
if (process.argv[1]?.endsWith('rotate-keys.ts')) {
  (async () => {
    const env = await import('node:fs').then((f) => (f.existsSync('.env') ? f.readFileSync('.env', 'utf8') : ''));
    for (const l of env.split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) process.env[m[1]] ??= m[2]; }
    await loadKmsKeys(); const db = new PrismaClient(); const apply = process.argv.includes('--apply');
    const r = await rotate(db, apply); console.log(`Clave activa: ${r.active} | modo: ${apply ? 'APLICAR' : 'simulacro'}`); console.table(r.stats);
    await db.$disconnect();
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
