#!/usr/bin/env bash
# Verifica un backup RESTAURÁNDOLO en una base temporal y comparando conteos con el manifiesto. No toca la base real.
# Uso: ADMIN_DATABASE_URL=postgresql://user:pass@host:5432/postgres BACKUP_PASSPHRASE=... scripts/restore-verify.sh ./backups/hidoc-<ts>
# Programar semanalmente: un backup que nunca se restauró no es un backup.
set -euo pipefail
B="${1:?carpeta del backup}"; : "${ADMIN_DATABASE_URL:?}"; : "${BACKUP_PASSPHRASE:?}"
( cd "$B" && sha256sum --check --quiet SHA256SUMS ) || { echo "FALLA: checksums no coinciden (backup corrupto o alterado)"; exit 1; }
TMP="$(mktemp -d)"; DB="hidoc_verify_$$"; trap 'psql "$ADMIN_DATABASE_URL" -qc "DROP DATABASE IF EXISTS $DB" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSPHRASE -in "$B/db.dump.enc" -out "$TMP/db.dump" || { echo "FALLA: no se pudo descifrar (passphrase incorrecta)"; exit 1; }
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSPHRASE -in "$B/files.tar.enc" -out "$TMP/files.tar"
tar -tf "$TMP/files.tar" >/dev/null || { echo "FALLA: files.tar ilegible"; exit 1; }
psql "$ADMIN_DATABASE_URL" -qc "CREATE DATABASE $DB"
V="${ADMIN_DATABASE_URL%/*}/$DB"
pg_restore --no-owner --dbname "$V" "$TMP/db.dump"
ok=1
while IFS='|' read -r t n; do
  got="$(psql "$V" -tAc "SELECT count(*) FROM \"$t\"")"
  if [ "$got" != "$n" ]; then echo "FALLA: $t esperado=$n restaurado=$got"; ok=0; else echo "ok  $t = $got"; fi
done < "$B/manifest.counts"
[ "$ok" = 1 ] && echo "BACKUP VERIFICADO: restaura y coincide con el manifiesto" || exit 1
