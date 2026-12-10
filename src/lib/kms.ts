import { KMSClient, DecryptCommand } from '@aws-sdk/client-kms';
import { setKmsKeys } from './crypto';

/**
 * Desenvuelve con AWS KMS las claves de datos de FIELD_ENCRYPTION_KEYS_KMS ("id:<base64 del blob cifrado>,...").
 * La primera es la activa. Credenciales: rol IAM de la instancia/PaaS (nunca claves en el código).
 * Para generar una: `aws kms generate-data-key --key-id <cmk> --key-spec AES_256` → guardar CiphertextBlob (base64)
 * en la variable; el Plaintext se descarta. NOTA: verificado contra un KMS simulado; probar contra AWS real antes de producción.
 */
export async function loadKmsKeys(): Promise<number> {
  const raw = process.env.FIELD_ENCRYPTION_KEYS_KMS; if (!raw) return 0;
  const kms = new KMSClient({ region: process.env.AWS_REGION ?? 'sa-east-1', ...(process.env.KMS_ENDPOINT ? { endpoint: process.env.KMS_ENDPOINT } : {}) });
  const out: [string, Buffer][] = [];
  for (const part of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    const i = part.indexOf(':'); const id = part.slice(0, i);
    const r = await kms.send(new DecryptCommand({ CiphertextBlob: Buffer.from(part.slice(i + 1), 'base64') }));
    if (!r.Plaintext || r.Plaintext.length !== 32) throw new Error(`KMS: la clave "${id}" no tiene 32 bytes`);
    out.push([id, Buffer.from(r.Plaintext)]);
  }
  setKmsKeys(out); return out.length;
}
