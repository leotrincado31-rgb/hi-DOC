# HI DOC! AI — diseño, guardarraíles y cómo conectar IA y audio

## Qué está implementado (Etapa 4)
| Función | Estado |
|---|---|
| Botón "ACTIVAR HI DOC! AI" desactivado por defecto; activación manual por consulta | ✅ |
| Consentimiento informado del paciente (registrado por el médico, auditado) y consentimiento de audio por separado | ✅ |
| Sólo plan con IA habilitada (configurable en admin), sólo consulta propia en borrador con autorización del paciente | ✅ |
| Texto de la consulta (notas/dictado), cifrado, **eliminado al firmar** | ✅ |
| Extracción de 14 secciones distinguiendo origen (paciente / documentado / profesional); no completa lo no mencionado | ✅ motor de reglas |
| Sugerencias (preguntas, diferenciales, estudios, alarmas) con aceptar/rechazar; lo rechazado no se re-propone | ✅ (checklists de semiología general para 7 síndromes) |
| Alergias registradas vs. fármacos mencionados; inconsistencias con la HC | ✅ |
| Borrador de HC con origen de cada dato; se agrega al formulario sin guardar; marca `createdByAi` | ✅ |
| Bibliografía **real** de PubMed (PMID verificable, tipo de publicación), nunca inventada | ✅ probado contra PubMed |
| Seudonimización antes de enviar a un proveedor externo; validación estricta de la salida del LLM; referencias sólo de las recuperadas | ✅ probado con proveedor simulado |
| Tope mensual de tokens por plan + registro de consumo (`AiUsage`) | ✅ |
| **IA generativa real** (preguntas libres, extracción de texto libre, segunda opinión) | ⛔ falta adaptador y API key |
| **Transcripción de audio** | ⛔ falta adaptador y API key (la captura en el navegador y el endpoint ya existen; responde 501 "no configurado") |
| Interacciones medicamentosas, ajuste por función renal | ⛔ requiere base farmacológica con licencia |
| Análisis de imágenes/OCR de estudios | ⛔ Etapa siguiente |

## Motor activo
Sin proveedor configurado se usa el **motor de reglas** (no es IA generativa; el panel lo dice). Con proveedor, `getAnalyzer()` pasa solo al analizador LLM.

## Para conectar la IA generativa
1. Implementar `LLMProvider` (`src/modules/ai/provider.ts`) en un adaptador, p. ej. `anthropic.ts` (POST a la API, devolver `text`, `tokensIn`, `tokensOut`, `model`).
2. Registrarlo en `getLLM()` según `AI_PROVIDER` / `ANTHROPIC_API_KEY`.
3. Firmar el contrato de tratamiento de datos con el proveedor (sin retención/entrenamiento) e informarlo en el consentimiento.
Todo lo demás (prompts, guardarraíles, validación, desidentificación, consumo) ya está.

## Para conectar el audio
Implementar `STTProvider` y devolverlo desde `getSTT()` (Deepgram/Whisper). El navegador envía segmentos de 8 s a `/api/ai/[eid]/transcribe`; el audio no se persiste.

## Límites que el médico debe conocer
Las sugerencias son apoyo a la decisión, no diagnóstico. Antes de lanzar con pacientes reales: evaluación regulatoria (ANMAT, software como producto médico), validación clínica con especialistas de los checklists y revisión legal del consentimiento.
