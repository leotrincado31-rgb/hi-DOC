#!/usr/bin/env bash
# Backup cifrado de HI DOC!: BD (pg_dump) + archivos (STORAGE_DIR) + manifiesto con conteos y checksums.
# Uso:  DATABASE_URL=... BACKUP_PASSPHRASE=... [BACKUP_DIR=./backups] [BACKUP_S3_URI=s3://bucket/prefix] scripts/backup.sh
# La passphrase se guarda FUERA del servidor (gestor de secretos): sin ella el backup no se puede abrir.
set -euo pipefail
: "${DATABASE_URL:?}"; : "${BACKUP_PASSPHRASE:?}"
DIR="${BACKUP_DIR:-./backups}"; TS="$(date -u +%Y%m%dT%H%M%SZ)"; OUT="$DIR/hidoc-$TS"; mkdir -p "$OUT"; chmod 700 "$DIR" "$OUT"
URL="${DATABASE_URL%%\?*}"   # quita ?schema=... que pg_dump no entiende
pg_dump --format=custom --no-owner "$URL" > "$OUT/db.dump"
if [ -d "${STORAGE_DIR:-./.storage}" ]; then tar -C "${STORAGE_DIR:-./.storage}" -cf "$OUT/files.tar" . ; else : > "$OUT/files.tar"; fi
# Manifiesto: conteos de las tablas críticas, para que la verificación detecte restauraciones incompletas
psql "$URL" -tAc "SELECT 'Appointment',count(*) FROM \"Appointment\" UNION ALL SELECT 'Encounter',count(*) FROM \"Encounter\" UNION ALL SELECT 'MedicalDocument',count(*) FROM \"MedicalDocument\" UNION ALL SELECT 'User',count(*) FROM \"User\" UNION ALL SELECT 'AuditLog',count(*) FROM \"AuditLog\"" > "$OUT/manifest.counts"
for f in db.dump files.tar; do
  openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_PASSPHRASE -in "$OUT/$f" -out "$OUT/$f.enc"; rm -f "$OUT/$f"
done
( cd "$OUT" && sha256sum db.dump.enc files.tar.enc manifest.counts > SHA256SUMS )
echo "$OUT"
if [ -n "${BACKUP_S3_URI:-}" ]; then aws s3 cp --recursive "$OUT" "$BACKUP_S3_URI/hidoc-$TS/" --sse AES256; fi
# Retención local: conserva los últimos BACKUP_KEEP (14 por defecto)
ls -1dt "$DIR"/hidoc-* | tail -n +"$(( ${BACKUP_KEEP:-14} + 1 ))" | xargs -r rm -rf
