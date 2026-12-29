// Se ejecuta una vez al iniciar el servidor.
export async function register() {
  // El `if` debe envolver los import(): así Next no compila código de Node para el entorno edge.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // En Vercel: dirección pública y archivos en la base (no hay disco), sin tener que configurarlo
    if (process.env.VERCEL) {
      if (process.env.VERCEL_PROJECT_PRODUCTION_URL) process.env.APP_URL ||= `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
      process.env.STORAGE_DRIVER ||= 'db';
    }
    // Sitio de PRUEBAS: clave de cifrado derivada de AUTH_SECRET (sirve sólo para datos ficticios)
    if (process.env.HIDOC_PRUEBAS === '1' && !process.env.FIELD_ENCRYPTION_KEYS && process.env.AUTH_SECRET) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(process.env.AUTH_SECRET));
      process.env.FIELD_ENCRYPTION_KEYS = `pruebas:${[...new Uint8Array(hash)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
    }
    // Claves envueltas por KMS (si están configuradas)
    if (process.env.FIELD_ENCRYPTION_KEYS_KMS) {
      const { loadKmsKeys } = await import('./lib/kms');
      await loadKmsKeys();
    }
  }
}
