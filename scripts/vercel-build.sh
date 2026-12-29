#!/bin/sh
# Construcción en Vercel. En el sitio de PRUEBAS (HIDOC_PRUEBAS=1) además prepara la base.
set -e
npx prisma generate
if [ "$HIDOC_PRUEBAS" = "1" ]; then
  if [ -z "$DATABASE_URL" ]; then echo "Falta la variable DATABASE_URL." >&2; exit 1; fi
  if [ "${#AUTH_SECRET}" -lt 32 ]; then echo "AUTH_SECRET necesita 32 caracteres o más." >&2; exit 1; fi
  if [ "${#DEMO_PASSWORD}" -lt 12 ]; then echo "DEMO_PASSWORD necesita 12 caracteres o más." >&2; exit 1; fi
  node scripts/check-db.mjs
  npx prisma db push --skip-generate
  npm run -s db:constraints
  npx tsx prisma/seed.ts
fi
npx next build
