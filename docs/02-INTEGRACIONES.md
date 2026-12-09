# Integraciones: cómo activarlas
Regla: las claves viven **sólo en variables de entorno del servidor**; nunca en el frontend. Mientras falte una, la función aparece como “no configurada”.

| Función | Proveedor sugerido | Variables | Dónde implementar |
|---|---|---|---|
| LLM (copiloto) | Anthropic Claude / OpenAI | `AI_PROVIDER`, `ANTHROPIC_API_KEY` | adaptador de `LLMProvider` en `src/modules/ai/` y registrarlo en `getLLM()` |
| Transcripción | Deepgram / Whisper | `DEEPGRAM_API_KEY` | `STTProvider` |
| OCR | Mistral OCR / Google Vision | según proveedor | `OCRProvider`; actualizar `ocrStatus` del documento |
| Evidencia científica | PubMed E-utilities (gratis) | `NCBI_API_KEY` (opcional) | módulo de recuperación: la IA sólo cita lo recuperado |
| Video | LiveKit Cloud / Daily | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | token server-side por `Appointment.videoRoom`; sala de espera por estado de turno |
| Email | Resend / SES | `RESEND_API_KEY` | `src/lib/mail.ts` + job de recordatorios |
| Pagos | Mercado Pago (AR) / Stripe | `MERCADOPAGO_ACCESS_TOKEN` | webhook → `Subscription`/`Payment` |
| Archivos | Cloudflare R2 / S3 | `S3_*` | otra implementación de `StorageProvider` |
| Firma digital / receta electrónica | según normativa provincial/nacional | — | `GeneratedDocument.verifyCode` ya prevé validación |
