# 06 · Lanzamiento: seguridad, operación y despliegue

## Implementado (verificado con tests y e2e)
| Área | Estado |
|---|---|
| Verificación en dos pasos (TOTP, RFC 6238) | ✅ Opcional para médicos/pacientes (`/cuenta/seguridad`), **obligatoria para ADMIN/SOPORTE en producción**. Secreto cifrado (AES-GCM), anti-replay, 8 códigos de recuperación de un solo uso (hash). Verificado con los vectores del RFC. |
| Recuperación de contraseña | ✅ Token de un solo uso (hash en BD, vence 1 h), respuesta genérica (no revela qué emails existen), no omite el 2.º factor. |
| Verificación de email | ✅ Enlace de 48 h al registrarse + reenvío. **No bloquea el uso** (decisión de producto pendiente: exigirla para reservar turnos/publicar perfil). |
| Rate-limit compartido entre instancias | ✅ En PostgreSQL (atómico) para login, registro, 2FA, recuperación. El resto de endpoints usa limitador en memoria (1 instancia); migrar al de BD es un cambio de una línea por llamada. |
| Cabeceras: CSP, HSTS, X-Frame, etc. | ✅ CSP sin scripts de terceros (`unsafe-inline` por requisito de Next.js). |
| Healthcheck `/api/health` + Dockerfile | ✅ |
| Móvil | ✅ Sin desbordes horizontales en 390 px en las pantallas principales (revisado). |

## Variables de entorno de producción
`DATABASE_URL`, `AUTH_SECRET` (≥32 car.), `FIELD_ENCRYPTION_KEY` (32 bytes, **distinta a la de desarrollo**; si se pierde, la HC cifrada es irrecuperable), `APP_URL`, `STORAGE_DIR` (volumen persistente), `CRON_SECRET`, `RESEND_API_KEY`+`MAIL_FROM` (sin esto los emails quedan `NOT_CONFIGURED`), `TURN_*` (video en redes restrictivas). Pagos: ver `05-PAGOS.md` (**no** habilitar `BILLING_ALLOW_SIMULATOR` en producción real).

## Despliegue (resumen)
1. PostgreSQL 16 gestionado, con backups automáticos y restauración probada.
2. `docker build -t hidoc .` → correr detrás de HTTPS (proxy/PaaS). `npx prisma db push` o migraciones + `npm run db:constraints` (restricción anti-solapamiento de turnos) en el primer arranque.
3. Crons (cada hora, `Authorization: Bearer $CRON_SECRET`): `/api/cron/reminders`, `/api/cron/billing`.
4. Crear el primer ADMIN fuera de la app (el seed demo **no** se corre en producción) y activarle 2FA.

## NO resuelto todavía (pendiente honesto)
- Gestión de claves con KMS y rotación de `FIELD_ENCRYPTION_KEY` (hoy una clave en variable de entorno).
- Almacenamiento de archivos en disco local (para multi-instancia: S3/R2 vía `StorageProvider`).
- Backups cifrados y plan de recuperación: a definir con el proveedor de hosting.
- Pentest externo, revisión legal (Ley 25.326/26.529, AAIP, consentimientos y términos reales), política de retención de datos.
- Recetas/firma digital oficial, pasarelas reales (MP/PayPal), facturación AFIP, pruebas de carga.
- Verificar en producción real que la CSP no bloquea ningún recurso externo que se agregue.
