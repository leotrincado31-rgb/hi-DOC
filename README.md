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
| Opiniones anónimas verificadas | 🟡 Modelo + moderación listos; formulario público PLANIFICADO |
| Certificados/recetas PDF, exportación HC | ⛔ PLANIFICADO |
| Emails (confirmaciones/recordatorios) | ⛔ PLANIFICADO (requiere RESEND_API_KEY/SES) |
| Videoconsulta (sala de espera, chat) | ⛔ Etapa 3 (modelo `videoRoom` listo; requiere proveedor WebRTC) |
| HI DOC! AI | ⛔ Etapa 4: interfaces y guardarraíles en `src/modules/ai/provider.ts`; **ningún proveedor conectado** |
| Pagos y suscripciones | ⛔ Etapa 5 (planes/límites ya funcionan; sin cobro) |

Cada integración externa se documenta en `docs/02-INTEGRACIONES.md`.

## Seguridad: lo que está y lo que falta
Está: bcrypt, JWT httpOnly, bloqueo por intentos, rate-limit, RBAC en middleware **y** en cada acción, cifrado de campos clínicos, validación de archivos por firma, headers de seguridad, auditoría.
Falta antes de producción: 2FA, verificación de email, rate-limit distribuido (Redis), gestión de claves (KMS) y rotación, backups verificados, pentest, revisión legal (Ley 25.326/26.529, RNBD, ANMAT para IA), política de retención.
