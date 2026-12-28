#!/bin/sh
# Arranque para despliegue/prueba: prepara la base (idempotente) y levanta la app.
#   ADMIN_EMAIL + ADMIN_PASSWORD  -> crea/actualiza el administrador
#   SEED_DEMO=1                   -> carga médicos/pacientes de DEMO (clave pública Demo-HiDoc-2026): SOLO para pruebas
set -e
# Sitio de PRUEBAS (render-pruebas.yaml): nunca con datos reales.
if [ "$HIDOC_PRUEBAS" = "1" ]; then
  if [ "${#DEMO_PASSWORD}" -lt 12 ]; then echo "Definí DEMO_PASSWORD con 12 caracteres o más." >&2; exit 1; fi
  export APP_URL="${APP_URL:-$RENDER_EXTERNAL_URL}"
  # Clave de cifrado derivada de AUTH_SECRET: sirve sólo para datos ficticios
  export FIELD_ENCRYPTION_KEYS="${FIELD_ENCRYPTION_KEYS:-pruebas:$(printf %s "$AUTH_SECRET" | sha256sum | cut -c1-64)}"
fi
npx prisma db push --skip-generate
npm run -s db:constraints
npx tsx prisma/seed.ts
if [ -n "$ADMIN_EMAIL" ] && [ -n "$ADMIN_PASSWORD" ]; then npx tsx scripts/create-admin.ts; fi
exec npx next start -p "${PORT:-3000}"
