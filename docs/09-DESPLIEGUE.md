# 09 · Guía de despliegue (paso a paso)

Sirve para cualquier proveedor que corra contenedores Docker (Render, Railway, Fly.io, un VPS, AWS, etc.) con una base PostgreSQL. No depende de uno en particular: elegí el que prefieras y revisá sus precios y regiones (conviene una región cercana, p. ej. São Paulo, por latencia).

## 1. Qué necesitás
| Pieza | Para qué | Notas |
|---|---|---|
| App (Docker) | La plataforma | Usa el `Dockerfile` del repo. Puerto 3000. Healthcheck: `/api/health`. |
| PostgreSQL 16 | Datos | Gestionada, con backups automáticos. |
| Dominio + HTTPS | Acceso seguro | El proveedor suele dar HTTPS automático. Es **obligatorio**: la cookie de sesión es `Secure` en producción. |
| Email (Resend) | Confirmar email, recuperar contraseña, avisos de turnos | Verificar el dominio de envío (SPF/DKIM). Sin esto el perfil del médico **no se publica** (exige email confirmado). |
| Volumen o S3 | Archivos (estudios, PDFs) | 1 instancia: volumen persistente en `STORAGE_DIR`. Más de una: S3 (`STORAGE_DRIVER=s3`). |

## 2. Variables de entorno (mínimas)
Generalas con `openssl rand -hex 32` (cada una distinta). **Guardalas en el gestor de secretos del proveedor, nunca en el repo.**

```
NODE_ENV=production
DATABASE_URL=postgresql://usuario:clave@host:5432/hidoc
AUTH_SECRET=<hex 32>                 # mín. 32 caracteres
FIELD_ENCRYPTION_KEYS=2026a:<64 hex> # ¡si se pierde, la HC cifrada es irrecuperable! Guardá una copia segura aparte
APP_URL=https://tudominio.com
CRON_SECRET=<hex 24>
RESEND_API_KEY=...   MAIL_FROM="HI DOC! <no-reply@tudominio.com>"
STORAGE_DIR=/data                    # montar un volumen persistente ahí (o usar S3)
PILOT_MODE=1                         # muestra el aviso "versión piloto"; quitarlo al lanzar
```
Para el piloto con pagos simulados agregar `BILLING_ALLOW_SIMULATOR=1` y `BILLING_WEBHOOK_SECRET=<hex>`. **Quitarlos antes de cobrar de verdad.** Videollamadas: `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` (un servidor TURN mejora mucho la conexión en redes restrictivas).

## 3. Primer arranque
1. Construir y publicar la imagen (`docker build -t hidoc .`) o conectar el repo al proveedor.
2. Con las variables cargadas, preparar la base **una sola vez**:
   ```bash
   npx prisma db push && npm run db:constraints
   SEED_DEMO= npm run db:seed        # carga sólo catálogos (especialidades, obras sociales, planes); SIN datos demo
   ```
   `db:constraints` es importante: instala la restricción que impide turnos superpuestos.
3. Crear tu usuario administrador (no uses el seed demo):
   ```bash
   ADMIN_EMAIL=vos@tumail.com ADMIN_PASSWORD='una-clave-larga-12+' npx tsx scripts/create-admin.ts
   ```
   Ingresá en `/login` y activá la verificación en dos pasos (es obligatoria para administración).
4. Programar las tareas periódicas (cron del proveedor o un servicio externo), con el encabezado `Authorization: Bearer $CRON_SECRET`:
   - cada hora: `GET /api/cron/reminders` y `GET /api/cron/billing`
   - una vez por día: `GET /api/cron/retention`
   - una vez por día: `scripts/backup.sh` (y una vez por semana `scripts/restore-verify.sh`, ver `08-OPERACION-Y-SEGURIDAD.md`)

## 4. Verificación después de publicar
- `https://tudominio.com/api/health` devuelve `{"status":"ok"}`.
- Registrá un médico de prueba y un paciente de prueba, confirmá el email (debe llegar el correo), reservá un turno y hacé una videoconsulta de ida y vuelta entre dos dispositivos.
- Entrá como admin, aprobá al médico en «Verificaciones» y mirá «Sugerencias».
- Corré el escaneo de seguridad contra el sitio de prueba: `BASE_URL=https://... node scripts/security-scan.cjs` (usa datos demo: hacelo en un entorno aparte, **no en el de producción con datos reales**).

## 5. Piloto: cómo recibir feedback
Con `PILOT_MODE=1` todos ven un aviso de versión piloto y un botón flotante «Enviar sugerencia». Los mensajes llegan a **Admin → Sugerencias**. Pedirles a los colegas que no incluyan datos de pacientes en los mensajes (la pantalla ya se lo recuerda).

## 6. Actualizar la app
Nuevo deploy de la imagen. Si cambió el esquema de datos: `npx prisma db push` (haciendo antes un backup). Si cambió `LEGAL_VERSION`, los usuarios deberán volver a aceptar los textos.
