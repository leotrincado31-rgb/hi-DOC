import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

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

export const storage: StorageProvider = {
  async put(data, ext) {
    const key = `${randomUUID()}.${ext.replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'bin'}`;
    await mkdir(root(), { recursive: true });
    await writeFile(join(root(), key), data, { mode: 0o600 });
    return key;
  },
  async get(key) {
    if (!/^[0-9a-f-]{36}\.[a-z0-9]{1,5}$/i.test(key)) throw new Error('Clave inválida');
    return readFile(join(root(), key));
  },
};

export const ALLOWED_MIME: Record<string, string> = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic',
};
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

/** Valida tipo, tamaño y firma real del archivo. Devuelve la extensión o un error. */
export function checkFile(buf: Buffer, mime: string): { ext: string } | { error: string } {
  const ext = ALLOWED_MIME[mime];
  if (!ext) return { error: 'Formato no permitido (PDF, JPG, PNG, WEBP, HEIC)' };
  if (buf.length > MAX_UPLOAD_BYTES) return { error: 'El archivo supera los 15 MB' };
  const ok = (ext === 'pdf' && buf.subarray(0, 4).toString() === '%PDF') || (ext === 'jpg' && buf[0] === 0xff && buf[1] === 0xd8)
    || (ext === 'png' && buf[0] === 0x89 && buf.subarray(1, 4).toString() === 'PNG') || (ext === 'webp' && buf.subarray(8, 12).toString() === 'WEBP') || ext === 'heic';
  return ok ? { ext } : { error: 'El contenido del archivo no coincide con su formato' };
}
