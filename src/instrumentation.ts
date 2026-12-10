// Se ejecuta una vez al iniciar el servidor: carga las claves envueltas por KMS (si están configuradas).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.FIELD_ENCRYPTION_KEYS_KMS) {
    const { loadKmsKeys } = await import('./lib/kms');
    await loadKmsKeys();
  }
}
