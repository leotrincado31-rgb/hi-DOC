import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { db } from './db';
import { MAX_UPLOAD_MB, TOO_BIG } from './upload-limit';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';

/**
 * Almacenamiento PRIVADO de archivos. Interfaz pensada para reemplazar por S3/R2:
 * implementar `StorageProvider` y exportarlo en `storage`. Los archivos NUNCA se sirven
 * por URL pública: se descargan vía /api/documents/[id] con control de acceso y auditoría.
 */
export interface StorageProvider {
  put(data: Buffer, ext: string): Promise<string>;
  get(key: string): Promise<Buffer>;
}
const root = () => resolve(process.env.STORAGE_DIR ?? './.storage');

const safeKey = (ext: string) => `${randomUUID()}.${ext.replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'bin'}`;
const KEY_RE = /^[0-9a-f-]{36}\.[a-z0-9]{1,5}$/i;

const disk: StorageProvider = {
  async put(data, ext) {
    const key = safeKey(ext);
    await mkdir(root(), { recursive: true });
    await writeFile(join(root(), key), data, { mode: 0o600 });
    return key;
  },
  async get(key) {
    if (!KEY_RE.test(key)) throw new Error('Clave inválida');
    return readFile(join(root(), key));
  },
};

/**
 * S3 (o compatible: R2, MinIO). Bucket PRIVADO, sin URLs públicas; cifrado en reposo del lado del servidor (SSE-S3, o SSE-KMS con S3_KMS_KEY_ID).
 * Credenciales por rol IAM / variables estándar de AWS. Variables: S3_BUCKET, S3_REGION, S3_ENDPOINT (opcional), S3_FORCE_PATH_STYLE=1.
 */
export function s3Provider(): StorageProvider {
  const bucket = process.env.S3_BUCKET; if (!bucket) throw new Error('S3_BUCKET no configurado');
  const c = new S3Client({ region: process.env.S3_REGION ?? 'sa-east-1', ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT } : {}), forcePathStyle: process.env.S3_FORCE_PATH_STYLE === '1' });
  return {
    async put(data, ext) {
      const key = safeKey(ext);
      await c.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: data, ...(process.env.S3_KMS_KEY_ID ? { ServerSideEncryption: 'aws:kms', SSEKMSKeyId: process.env.S3_KMS_KEY_ID } : { ServerSideEncryption: 'AES256' }) }));
      return key;
    },
    async get(key) {
      if (!KEY_RE.test(key)) throw new Error('Clave inválida');
      const r = await c.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      return Buffer.from(await r.Body!.transformToByteArray());
    },
  };
}
/** En la base de datos: para servidores sin disco propio (Vercel) y poco volumen. Con uso real conviene S3. */
export const dbProvider: StorageProvider = {
  async put(data, ext) { const key = safeKey(ext); await db.storedFile.create({ data: { key, data: new Uint8Array(data) } }); return key; },
  async get(key) {
    if (!KEY_RE.test(key)) throw new Error('Clave inválida');
    return Buffer.from((await db.storedFile.findUniqueOrThrow({ where: { key } })).data);
  },
};
// STORAGE_DRIVER=s3 para producción multi-instancia; db guarda en PostgreSQL (por defecto en Vercel); si no, disco local (1 instancia + volumen persistente).
export const storage: StorageProvider = (() => {
  let impl: StorageProvider | null = null;
  const get = () => (impl ??= process.env.STORAGE_DRIVER === 's3' ? s3Provider() : process.env.STORAGE_DRIVER === 'db' ? dbProvider : disk);
  return { put: (d, e) => get().put(d, e), get: (k) => get().get(k) };
})();

export const ALLOWED_MIME: Record<string, string> = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic',
};
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

/** Valida tipo, tamaño y firma real del archivo. Devuelve la extensión o un error. */
export function checkFile(buf: Buffer, mime: string): { ext: string } | { error: string } {
  const ext = ALLOWED_MIME[mime];
  if (!ext) return { error: 'Formato no permitido (PDF, JPG, PNG, WEBP, HEIC)' };
  if (buf.length > MAX_UPLOAD_BYTES) return { error: TOO_BIG };
  const ok = (ext === 'pdf' && buf.subarray(0, 4).toString() === '%PDF') || (ext === 'jpg' && buf[0] === 0xff && buf[1] === 0xd8)
    || (ext === 'png' && buf[0] === 0x89 && buf.subarray(1, 4).toString() === 'PNG') || (ext === 'webp' && buf.subarray(8, 12).toString() === 'WEBP') || ext === 'heic';
  return ok ? { ext } : { error: 'El contenido del archivo no coincide con su formato' };
}
