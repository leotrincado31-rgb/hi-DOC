# HI DOC! — Plataforma de salud digital

Monolito modular: **Next.js 15 · TypeScript · Tailwind · PostgreSQL · Prisma**. Ver `docs/01-ARQUITECTURA.md`.

## Puesta en marcha
```bash
cp .env.example .env        # completar AUTH_SECRET y FIELD_ENCRYPTION_KEY (openssl rand ...)
npm install
npm run db:setup            # esquema + restricciones anti-superposición + catálogos/planes
SEED_DEMO=1 npm run db:seed # (opcional) datos FICTICIOS de demo
npm run dev                 # http://localhost:3000
npm test                    # pruebas de cifrado, agenda, concurrencia y búsqueda
```
Cuentas demo (clave `Demo-HiDoc-2026`): `admin@hidoc.demo`, `paciente@hidoc.demo`, `lucia.fernandez@hidoc.demo`. **No usar datos reales hasta completar la Etapa 6 (seguridad/legal).**

## Estado real por módulo
| Módulo | Estado |
|---|---|
| Registro/login, roles, sesión, bloqueo por intentos, auditoría | ✅ Implementado y probado |
| Perfil médico, carga de credenciales, verificación por admin | ✅ |
| Agenda: horarios, bloqueos, turnos sin superposición (restricción en BD) | ✅ Probado con reservas concurrentes |
| Buscador: filtros, distancia, mapa (Leaflet/OSM) | ✅ (coordenadas manuales; geocodificación PLANIFICADO) |
| Perfil público + reserva | ✅ |
| Historia clínica con notas cifradas (AES-256-GCM), acceso por autorización del paciente | ✅ |
| Documentos privados con descarga controlada y auditada; captura desde cámara móvil | ✅ (OCR: PLANIFICADO) |
| Panel paciente / médico / admin (verificación, planes y límites editables, auditoría) | ✅ |
| Opiniones anónimas verificadas (sólo con turno completado, 1 por turno, filtro de datos personales, moderación, respuesta del médico, pedido de revisión) | ✅ |
| Certificados, reposo, constancias, derivaciones, informes, indicaciones en PDF con código de validación pública (`/verificar/CÓDIGO`) y exportación de HC a PDF | ✅ (firma digital certificada y receta electrónica oficial: PLANIFICADO; las recetas salen como "constancia de indicación") |
| Emails de confirmación/cancelación/recordatorio (outbox + Resend + cron `/api/cron/reminders`) | ✅ código listo; **sin `RESEND_API_KEY` no se envían** (quedan `NOT_CONFIGURED`) |
| **Videoconsulta** WebRTC 1:1: consentimiento, sala de espera, admisión por el médico, audio/video, chat, archivos, duración, sin grabación, límite mensual por plan | ✅ Probado con dos navegadores reales. Para redes estrictas configurar TURN (`TURN_URL…`). Escala masiva/grupal: migrar a SFU (LiveKit) |
| **HI DOC! AI** (activación manual, consentimiento, panel, extracción, sugerencias, borrador de HC, PubMed real, límites) | ✅ con **motor de reglas**; IA generativa y audio con **cuenta propia del profesional (BYOK)**: ✅ implementado, pendiente de probar con claves reales (ver `docs/03-HI-DOC-AI.md`); revisión regulatoria: `docs/04-REGULATORIO.md` |
| Pagos y suscripciones | 🟡 **SIMULADOR** (Etapa 5): checkout, alta/renovación/fallo/cancelación, gracia de 7 días, vuelta a Free, webhook con firma HMAC, idempotencia, `/doctor/plan` y `/admin/suscripciones`. **No cobra dinero.** Mercado Pago y PayPal: sin implementar (ver `docs/05-PAGOS.md`) |
| Resumen de historia clínica, transcripción de videoconsulta con permiso del paciente y asistente de agenda | ✅ probado con servicios simulados; falta probar con claves reales (`docs/11-IA-CONSULTORIO.md`) |
| Envío de HC por email seguro | ⛔ PLANIFICADO |

Cada integración externa se documenta en `docs/02-INTEGRACIONES.md`.

## Seguridad: lo que está y lo que falta
Está: bcrypt, JWT httpOnly, bloqueo por intentos, rate-limit, RBAC en middleware **y** en cada acción, cifrado de campos clínicos, validación de archivos por firma, headers de seguridad, auditoría.
Falta antes de producción: gestión de claves (KMS) y rotación, backups verificados, pentest, revisión legal (Ley 25.326/26.529, RNBD), política de retención, almacenamiento de archivos multi-instancia. (2FA, verificación de email y rate-limit compartido ya están: ver `docs/06-LANZAMIENTO.md`.)

**Etapa 6 (lanzamiento, parcial):** 2FA TOTP, recuperación de contraseña, verificación de email, rate-limit compartido, CSP, healthcheck, Dockerfile. Detalle y pendientes en `docs/06-LANZAMIENTO.md`.

**Etapa 6 (cierre):** claves versionadas + KMS + rotación, S3, backups verificados, escaneo de seguridad, contratos/declaraciones de registro, retención y factura opcional: ver `docs/07-LEGAL.md` y `docs/08-OPERACION-Y-SEGURIDAD.md`.

**Para publicar el piloto:** `docs/09-DESPLIEGUE.md` (paso a paso), `scripts/create-admin.ts`, aviso `PILOT_MODE` y bandeja de sugerencias en Admin.
- [10 · Cómo probar la app](docs/10-PROBAR.md) (local con Docker u online)
