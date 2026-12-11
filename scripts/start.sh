#!/bin/sh
# Arranque para despliegue/prueba: prepara la base (idempotente) y levanta la app.
#   ADMIN_EMAIL + ADMIN_PASSWORD  -> crea/actualiza el administrador
#   SEED_DEMO=1                   -> carga médicos/pacientes de DEMO (clave pública Demo-HiDoc-2026): SOLO para pruebas
set -e
npx prisma db push --skip-generate
npm run -s db:constraints
npx tsx prisma/seed.ts
if [ -n "$ADMIN_EMAIL" ] && [ -n "$ADMIN_PASSWORD" ]; then npx tsx scripts/create-admin.ts; fi
exec npx next start -p "${PORT:-3000}"
