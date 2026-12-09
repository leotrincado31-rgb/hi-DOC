# HI DOC! — Arquitectura, diseño y plan de MVP (Etapa 1)

> Estado honesto: este documento marca en cada módulo si está **IMPLEMENTADO**, **PREPARADO** (interfaz + adaptador, falta credencial/proveedor) o **PLANIFICADO**.

## 1. Arquitectura general

**Decisión: monolito modular en Next.js (App Router) + PostgreSQL + Prisma.**
Para una startup con recursos limitados es la opción más robusta y barata: un solo despliegue, transacciones ACID entre agenda/pagos/historia clínica, y módulos con fronteras claras para extraer a servicios más adelante.

```
 Navegador / Móvil (PWA)
        │ HTTPS
 ┌──────▼───────────────────────────────────────────────┐
 │ Next.js 15 (React 19, TS, Tailwind)                  │
 │  app/(public)   landing, buscador, perfil público    │
 │  app/doctor     panel profesional                    │
 │  app/paciente   panel paciente                       │
 │  app/admin      panel administración                 │
 │  app/api/*      route handlers (REST, zod)           │
 │  middleware     sesión + RBAC por rol                │
 ├──────────────────────────────────────────────────────┤
 │ src/modules/*  (lógica de dominio, sin React)        │
 │  auth · users · doctors · patients · agenda          │
 │  clinical · documents · reviews · billing · admin    │
 │  telemed · ai (capa multi-proveedor)                 │
 ├──────────────────────────────────────────────────────┤
 │ src/lib/*  prisma, crypto, audit, rate-limit, env    │
 └───────┬──────────────┬───────────────┬───────────────┘
         │              │               │
   PostgreSQL     Storage privado   Proveedores externos (adaptadores)
   (Prisma)       (local→S3/R2)     IA · STT · Video · Pagos · Email · Mapas
```

### Módulos y fronteras
| Módulo | Responsabilidad | Regla de oro |
|---|---|---|
| auth | registro, login, sesión JWT httpOnly, roles, reset | Contraseñas bcrypt; sesión firmada; rate-limit |
| doctors | perfil, credenciales, verificación, búsqueda | Insignia sólo tras revisión admin |
| agenda | disponibilidad, bloqueos, turnos | Sin superposición (restricción en transacción) |
| clinical | historia longitudinal, consultas, alergias, medicación | Acceso sólo médico tratante con relación activa/consentimiento |
| documents | archivos privados, OCR (adaptador) | Nunca URL pública; descarga firmada y auditada |
| reviews | opiniones anónimas verificadas | Sólo con turno completado; token único por turno |
| billing | planes, límites, suscripciones | Límites en BD, no en código |
| ai | copiloto clínico | Sugiere, nunca ordena; todo pasa por aprobación del médico |
| admin | validación, moderación, métricas, auditoría | Sin acceso a contenido clínico por defecto |

### Capa de IA multimodelo (Etapa 4, interfaz ya definida)
`src/modules/ai/provider.ts` define `LLMProvider`, `STTProvider`, `OCRProvider`. Adaptadores intercambiables (Anthropic, OpenAI, Gemini, local) elegidos por variable de entorno y por registro en tabla `AiUsage` (consumo/costos por médico). Claves **sólo en el servidor**.
Guardarraíles obligatorios: (1) activación manual y consentimiento del paciente registrado; (2) prompt de sistema que prohíbe inventar datos/bibliografía; (3) salida estructurada con campo `fuente` verificable (recuperación desde PubMed/otras fuentes, no memoria del modelo); (4) borrador siempre `DRAFT` hasta aprobación; (5) no se envían datos identificatorios al proveedor (seudonimización previa); (6) sin entrenamiento con datos reales.

### Seguridad y cumplimiento
- TLS en tránsito; cifrado en reposo del disco/BD del proveedor + **cifrado a nivel de campo (AES-256-GCM)** para notas clínicas sensibles (`src/lib/crypto.ts`).
- RBAC: `PATIENT`, `DOCTOR`, `CLINIC_ADMIN`, `ADMIN`, `SUPPORT`. Admin ≠ acceso clínico.
- Auditoría append-only (`AuditLog`) de lectura/escritura clínica y de acciones admin.
- Consentimientos versionados (`Consent`): datos personales (Ley 25.326), telemedicina, IA/grabación, compartir HC (Ley 26.529).
- Conservación: HC retenida ≥10 años (Argentina, criterio general; validar por jurisdicción con asesor legal). Eliminación = anonimización de cuenta, no de HC obligatoria.
- Residencia de datos configurable por país (`Country.dataRegion`) para expansión.
- **Aviso:** el cumplimiento normativo real (inscripción RNBD ante la AAIP, receta electrónica, firma digital) requiere validación legal; aquí se deja la arquitectura preparada.

## 2. Diseño visual
- **Nombre/logo:** wordmark “HI DOC!” con isotipo: burbuja de chat + cruz médica + latido (SVG original en `public/logo.svg`).
- **Paleta:** Azul profundo `#0B2A5B` (marca) · Celeste tech `#2DA8FF` · Turquesa `#14C8B4` (secundario) · Fondo `#F6F9FC` · Texto `#0F1B2D`. Modo oscuro opcional (tokens CSS).
- **Tipografía:** Inter. Radios 14–20px, sombras suaves, bordes 1px, mucho aire (Stripe/Linear/Apple).
- **Principios:** (1) el médico trabaja rápido: atajos y densidad cómoda; (2) panel de IA lateral discreto y colapsable; (3) móvil primero para escáner y paciente; (4) estados de error/vacío cuidados.

## 3. Mapa de navegación
```
Público: / · /medicos (buscador lista+mapa) · /medicos/[slug] · /precios · /login · /registro
Paciente /paciente: inicio · buscar · turnos · videoconsulta/[id] · documentos · mis médicos · perfil y privacidad
Doctor /doctor: inicio (hoy) · agenda · pacientes · pacientes/[id] (HC) · consulta/[id] (+ panel HI DOC! AI) ·
                documentos · perfil profesional · verificación · plan
Admin /admin: usuarios · verificaciones · opiniones · planes y límites · suscripciones/pagos · IA (consumo) · auditoría
```

## 4. Base de datos
Ver `prisma/schema.prisma` (fuente de verdad). Entidades:
`User, Session?, Doctor, DoctorCredential, Education, Institution, Specialty, DoctorSpecialty, InsuranceProvider, DoctorInsurance, Location, AvailabilityRule, TimeBlock, Appointment, Patient, PatientAllergy, PatientMedication, PatientAccessGrant, Consent, Encounter, ClinicalNote(cifrada), Diagnosis, MedicalDocument, GeneratedDocument, Review, ReviewReply, Plan, Subscription, Payment, UsageCounter, AiSession, AiSuggestion, AiUsage, AuditLog, Complaint`.

## 5. Plan de desarrollo del MVP
| Sprint | Entregable | Estado |
|---|---|---|
| 0 | Repo, arquitectura, esquema BD | ✅ |
| 1 | Auth + roles + sesión + middleware | ✅ |
| 2 | Perfil médico y paciente | ✅ |
| 3 | Agenda, disponibilidad, turnos sin superposición | ✅ |
| 4 | Buscador (filtros + distancia) y perfil público | ✅ |
| 5 | Historia clínica básica + documentos | ✅ |
| 6 | Dashboard médico y paciente, emails (adaptador) | ✅ / emails PREPARADO |
| 7 | Telemedicina (proveedor WebRTC) | PLANIFICADO Etapa 3 |
| 8 | HI DOC! AI | PLANIFICADO Etapa 4 (interfaz lista) |

## 6. Tecnologías y servicios (elegidos por costo/robustez)
| Necesidad | Elección inicial | Alternativa | Costo inicial |
|---|---|---|---|
| Hosting app | Vercel o Fly.io/Railway | VPS + Docker | USD 0–20 |
| BD | PostgreSQL (Neon/Supabase/Railway) | RDS | USD 0–25 |
| Archivos | Cloudflare R2 (S3-compatible) | S3 | ~USD 0 |
| Video | LiveKit Cloud o Daily (WebRTC) | Jitsi self-host | free tier |
| STT tiempo real | Deepgram / Whisper API | Whisper local | por uso |
| LLM | Anthropic Claude (principal) + 2º proveedor | OpenAI/Gemini | por uso |
| OCR | Mistral OCR / Google Vision / Tesseract | — | por uso |
| Pagos AR | Mercado Pago (suscripciones) | Stripe (resto del mundo) | comisión |
| Email | Resend / Amazon SES | — | free tier |
| Mapas | OpenStreetMap + Leaflet (gratis) | Mapbox/Google | USD 0 |
| Evidencia | PubMed E-utilities, NICE, OMS, FDA, ANMAT | — | gratis |

## Mejoras detectadas (visión de fundador)
1. **Verificación REFEPS/SISA**: la matrícula se puede contrastar con el registro público federal (REFEPS) → insignia más confiable y barata que revisión manual total.
2. **El diferencial de IA no debe ser “chatbot”** sino reducción de tiempo administrativo: la HC borrador ahorra 5–10 min/consulta; es lo que justifica Premium.
3. **Riesgo regulatorio**: software que sugiere diagnósticos puede ser Software as Medical Device (normativa ANMAT de productos médicos; ver docs/04-REGULATORIO.md y confirmar la disposición vigente con un especialista). Posicionar como “apoyo a la decisión, sin diagnóstico autónomo” y consultar regulatorio antes de lanzar IA.
4. **Reseñas anónimas verificadas**: token de un solo uso por turno completado; el médico nunca ve quién fue.
5. **Disponibilidad en tiempo real** es el motor de conversión del buscador (priorizar “primer turno disponible”).
6. **Modelo B2B**: planes de clínica con múltiples médicos y recepción.
