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
| **IA generativa real** con cuenta propia del profesional (BYOK): Anthropic / OpenAI / Gemini | ✅ código + pruebas simuladas; ⛔ falta probar con claves reales |
| **Transcripción de audio** (Deepgram / OpenAI, cuenta propia) con separación de hablantes | ✅ código + pruebas simuladas; ⛔ falta probar con claves reales |
| Interacciones medicamentosas, ajuste por función renal | ⛔ requiere base farmacológica con licencia |
| Análisis de imágenes/OCR de estudios | ⛔ Etapa siguiente |

## Motor activo
Sin proveedor configurado se usa el **motor de reglas** (no es IA generativa; el panel lo dice). Con proveedor, `getAnalyzer()` pasa solo al analizador LLM.

## IA y audio: cada profesional conecta su propia cuenta (BYOK)
Desde **Panel → IA y audio** (plan Premium) el médico elige proveedor y pega su clave:
- IA: Anthropic (Claude), OpenAI (GPT) o Google (Gemini), con el modelo que quiera. 
- Audio: Deepgram (recomendado: español, separación de hablantes) u OpenAI.
- La clave se valida con una llamada real, se guarda **cifrada**, no vuelve al navegador y se puede quitar. El consumo lo paga el profesional en su cuenta.
- Una suscripción de consumo (ChatGPT Plus, Claude Pro, Gemini Advanced) **no incluye API**: hace falta una clave de la consola del proveedor y un plan de pago que no entrene con los datos.
- Orden de resolución: cuenta propia → clave de la plataforma (`DEEPGRAM_API_KEY`, futuro plan administrado) → motor de reglas.
- Estado de verificación: los adaptadores están probados contra servidores simulados que replican el contrato de cada API; **falta una prueba con claves reales de cada proveedor** (los cuerpos y cabeceras siguen la documentación pública de cada uno).
- Gateways/proxy: `ANTHROPIC_BASE_URL`, `OPENAI_BASE_URL`, `GEMINI_BASE_URL`, `DEEPGRAM_BASE_URL`.

## Límites que el médico debe conocer
Las sugerencias son apoyo a la decisión, no diagnóstico. Antes de lanzar con pacientes reales: evaluación regulatoria (ANMAT, software como producto médico), validación clínica con especialistas de los checklists y revisión legal del consentimiento.
