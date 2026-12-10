# 08 · Claves, archivos, backups y seguridad

## Gestión de claves y rotación (implementado)
- **Llavero versionado** (`src/lib/crypto.ts`): cada dato cifrado lleva el id de la clave (`2026b:iv:tag:dato`). Se cifra con la clave **activa** (la primera) y se descifra con la que corresponda → rotar no rompe datos viejos.
- **Rotar**: (1) agregar la clave nueva al frente de `FIELD_ENCRYPTION_KEYS` y desplegar; (2) `npx tsx scripts/rotate-keys.ts` (simulacro) y luego `--apply` (re-cifra todas las columnas listadas en `src/lib/enc-fields.ts`; idempotente); (3) con "pendientes = 0" y un backup posterior, retirar la clave vieja. Probado en test (incluye que sin la clave vieja los datos nuevos siguen legibles).
- **KMS**: con `FIELD_ENCRYPTION_KEYS_KMS` las claves de datos viven **envueltas por AWS KMS** y se desenvuelven al arrancar (`src/instrumentation.ts`); en la config nunca hay una clave en texto plano. ⚠️ Verificado contra un **KMS simulado**, no contra AWS real: requiere una cuenta AWS, una CMK, un rol IAM con `kms:Decrypt` y una prueba real antes de producción.
- Si se agrega una columna `*Enc`, agregarla a `enc-fields.ts` o la rotación no la cubrirá.

## Archivos en S3 (implementado)
`STORAGE_DRIVER=s3` + `S3_BUCKET` (bucket **privado**, sin URLs públicas; los archivos siguen sirviéndose por la API con control de acceso y auditoría). Cifrado en reposo SSE-S3, o SSE-KMS con `S3_KMS_KEY_ID`. Compatible con R2/MinIO (`S3_ENDPOINT`). ⚠️ Verificado contra un S3 **simulado** (firma SigV4 presente, SSE, put/get, claves seguras); falta una prueba contra el proveedor real. No hay migración automática de archivos del disco local a S3 (si ya hay archivos, copiar el directorio al bucket con los mismos nombres).

## Backups (implementado y probado)
- `scripts/backup.sh`: `pg_dump` + archivos + manifiesto de conteos, **cifrado AES-256** con `BACKUP_PASSPHRASE` (guardarla fuera del servidor), checksums SHA-256, retención local y subida opcional a S3.
- `scripts/restore-verify.sh <carpeta>`: verifica checksums, descifra, **restaura en una base temporal** y compara conteos con el manifiesto; la elimina al terminar. Probado: restaura OK, detecta passphrase incorrecta y archivo corrupto.
- Falta de infraestructura (no de código): programar backup diario + verificación semanal (cron), destino externo a la misma cuenta/región, y alertas si fallan. Un backup que nunca se restauró no es un backup.

## Seguridad: qué se hizo y qué NO
- **`scripts/security-scan.cjs`** (propio, repetible): 55 chequeos — acceso sin sesión, aislamiento entre roles/usuarios (IDOR), cron/webhooks, cabeceras y cookies, CSRF por Origin, XSS/SQLi/traversal, enumeración de usuarios, fuerza bruta. Encontró y se corrigió un hallazgo (byte nulo en la URL → 500). Resultado actual: sin hallazgos en ese alcance.
- **`npm audit`**: 6 avisos (5 altos) en dependencias de **build/CLI** (`prisma` CLI → `effect`/`deepmerge-ts`; `postcss` embebido en Next). No se ejecutan con entrada de usuarios en runtime. Se corrigen sólo con saltos mayores (Prisma 7, Next 16): **riesgo aceptado temporalmente**, a re-evaluar al planificar esas migraciones.
- ⚠️ **Esto NO es un pentest externo.** Un pentest independiente lo hace un tercero (humano, con alcance y contrato) y no puede sustituirse con scripts propios. Recomendado antes del lanzamiento y después de cada cambio grande. Alcance sugerido: autenticación/2FA/recuperación, autorización (HC, documentos, IA), videoconsulta (señalización/WebRTC), webhooks de pago, subida de archivos, API de IA/BYOK, infraestructura (TLS, cabeceras, buckets, base).
