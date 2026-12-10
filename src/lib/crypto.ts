import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';

/**
 * Cifrado a nivel de campo AES-256-GCM con LLAVERO VERSIONADO (permite rotar claves sin perder datos).
 * Formato del dato: <idClave>:iv:tag:ciphertext (base64). El id viaja con el dato, así que datos viejos
 * se descifran con su clave original mientras los nuevos se cifran con la ACTIVA.
 *
 * Origen de las claves (en orden):
 *  - FIELD_ENCRYPTION_KEYS="2026b:<64hex>,v1:<64hex>"  → la PRIMERA es la activa (cifra); las demás sólo descifran.
 *  - FIELD_ENCRYPTION_KEY=<64hex>                       → modo simple/legado: id "v1".
 *  - FIELD_ENCRYPTION_KEYS_KMS="2026c:<base64>,..."     → claves de datos envueltas por AWS KMS; se desenvuelven
 *    al arrancar (src/instrumentation.ts → src/lib/kms.ts). Con KMS la clave NUNCA está en texto plano en la config.
 */
const ID = /^[A-Za-z0-9_-]{1,16}$/;
let injected: { active?: string; keys: Map<string, Buffer> } | null = null;
/** Lo usa kms.ts tras desenvolver las claves. Las del llavero por entorno se mantienen como respaldo. */
export function setKmsKeys(entries: [string, Buffer][]) { injected = { active: entries[0]?.[0], keys: new Map(entries) }; }

function envKeys(): [string, Buffer][] {
  const out: [string, Buffer][] = [];
  const list = process.env.FIELD_ENCRYPTION_KEYS;
  if (list) for (const part of list.split(',').map((s) => s.trim()).filter(Boolean)) {
    const [id, hex] = part.split(':');
    if (!ID.test(id ?? '') || !/^[0-9a-f]{64}$/i.test(hex ?? '')) throw new Error('FIELD_ENCRYPTION_KEYS: formato "id:64hex,id:64hex"');
    out.push([id, Buffer.from(hex, 'hex')]);
  }
  const legacy = process.env.FIELD_ENCRYPTION_KEY;
  if (legacy) { if (legacy.length !== 64) throw new Error('FIELD_ENCRYPTION_KEY debe ser 64 caracteres hex (32 bytes)'); if (!out.some(([i]) => i === 'v1')) out.push(['v1', Buffer.from(legacy, 'hex')]); }
  return out;
}
function ring(): { active: string; keys: Map<string, Buffer> } {
  const e = envKeys(); const keys = new Map<string, Buffer>(e);
  let active = e[0]?.[0];
  if (injected) { for (const [i, k] of injected.keys) keys.set(i, k); active = injected.active ?? active; }
  if (!active) throw new Error('Sin claves de cifrado: definí FIELD_ENCRYPTION_KEYS (o FIELD_ENCRYPTION_KEY, o FIELD_ENCRYPTION_KEYS_KMS)');
  return { active, keys };
}
export const activeKeyId = () => ring().active;
/** Id de la clave con que se cifró un dato (para saber si hay que re-cifrarlo). */
export const keyIdOf = (blob: string | null | undefined) => (blob ? blob.split(':')[0] : null);

export function encryptField(plain: string | null | undefined): string | null {
  if (plain == null || plain === '') return null;
  const { active, keys } = ring();
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keys.get(active)!, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [active, iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join(':');
}
export function decryptField(blob: string | null | undefined): string {
  if (!blob) return '';
  const [id, iv, tag, data] = blob.split(':');
  const k = ring().keys.get(id);
  if (!k) throw new Error(`Clave de cifrado "${id}" no disponible: no se puede descifrar este dato`);
  const d = createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
}
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
