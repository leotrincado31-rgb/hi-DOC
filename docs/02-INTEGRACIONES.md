# Integraciones: cómo activarlas
Regla: las claves viven **sólo en variables de entorno del servidor**; nunca en el frontend. Mientras falte una, la función aparece como “no configurada”.

| Función | Proveedor sugerido | Variables | Dónde implementar |
|---|---|---|---|
| LLM (copiloto) | Anthropic Claude / OpenAI | `AI_PROVIDER`, `ANTHROPIC_API_KEY` | adaptador de `LLMProvider` en `src/modules/ai/` y registrarlo en `getLLM()` |
| Transcripción | Deepgram / Whisper | `DEEPGRAM_API_KEY` | `STTProvider` |
| OCR | Mistral OCR / Google Vision | según proveedor | `OCRProvider`; actualizar `ocrStatus` del documento |
| Evidencia científica | PubMed E-utilities (gratis) | `NCBI_API_KEY` (opcional) | módulo de recuperación: la IA sólo cita lo recuperado |
| Video 1:1 (ya implementado, P2P) | STUN gratis; TURN: coturn / Twilio / Cloudflare / Metered | `STUN_URL`, `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` | `src/modules/telemed/access.ts` (`iceServers`). Sin TURN, ~10-15% de usuarios tras redes restrictivas no conectan |
| Video escalable (futuro) | LiveKit Cloud / Daily (SFU) | `LIVEKIT_*` | reemplazar `CallRoom` por el SDK; la API de sala/admisión/fin ya existe |
| Email | Resend (implementado) / SES | `RESEND_API_KEY`, `MAIL_FROM`, `CRON_SECRET` | `src/lib/mail.ts`; programar `GET /api/cron/reminders` cada hora con `Authorization: Bearer $CRON_SECRET` |
| Pagos | Mercado Pago (AR) / Stripe | `MERCADOPAGO_ACCESS_TOKEN` | webhook → `Subscription`/`Payment` |
| Archivos | Cloudflare R2 / S3 | `S3_*` | otra implementación de `StorageProvider` |
| Firma digital / receta electrónica | según normativa provincial/nacional | — | `GeneratedDocument.verifyCode` ya prevé validación |
