# 07 · Legal, consentimientos y retención de datos

> ⚠️ **Los textos legales de `src/modules/legal/documents.ts` son un BORRADOR redactado sin abogado.** Están marcados como tales en pantalla. Antes de lanzar deben ser revisados/aprobados por un abogado matriculado (datos personales y salud). Los datos entre [corchetes] (razón social, CUIT, domicilio, jurisdicción, email de privacidad, inscripción en el RNBD) están por completar. Nada de esto es asesoramiento legal.

## Implementado
| Qué | Cómo |
|---|---|
| **Paciente al registrarse** | Dos aceptaciones expresas y separadas: (1) Términos y Condiciones + Privacidad, (2) consentimiento informado para el tratamiento de **datos de salud** (sensibles, Ley 25.326). Teléfono obligatorio. |
| **Médico al registrarse** | Aceptación del **Contrato de uso para Profesionales** + **declaración jurada** con 4 declaraciones (matrícula veraz y vigente/sin inhabilitación; responsabilidad del acto médico y secreto profesional; consentimiento del paciente para telemedicina/IA/audio; IA sólo como apoyo). Todas obligatorias: si falta una no se crea la cuenta (validado en el servidor). |
| **Prueba de aceptación** | Un registro `Consent` por aceptación: usuario, tipo, **versión del texto**, fecha e IP. |
| **Re-aceptación** | Al subir `LEGAL_VERSION` todos los usuarios son redirigidos a `/legal/aceptar` hasta aceptar la versión nueva. |
| **Textos públicos** | `/legal/terminos-paciente`, `/legal/consentimiento-datos-salud`, `/legal/contrato-profesional`, `/legal/privacidad`. |
| **Factura (opcional, la elige el paciente)** | Al reservar: nombre/razón social, DNI/CUIL/CUIT (cifrado en BD) y condición frente al IVA. El médico la ve en `/doctor/facturas`, la **emite fuera de la app (ARCA/AFIP)** y la marca «enviada» (con n.º de comprobante opcional); el paciente ve el estado. HI DOC! **no** emite ni envía facturas. |
| **Reglas de acceso** | Reservar turno exige **teléfono** cargado (`Mis datos`). El perfil del médico **se publica sólo con el email confirmado** (si no: 404 público y fuera del buscador; el médico ve un aviso). |

> El teléfono se exige pero **no se verifica por SMS/WhatsApp** (no hay proveedor integrado). Si se quiere verificarlo, hay que contratar uno (Twilio, etc.) e integrarlo.

## Política de retención (implementada en `/api/cron/retention`, diaria)
| Dato | Plazo |
|---|---|
| Historia clínica | **No se borra**: mínimo 10 años (Ley 26.529). Con baja de cuenta se restringe el uso, no se elimina. |
| Transcripción de audio de IA | Se elimina al firmar la consulta (ya implementado) |
| Chat y señalización de videollamadas | 30 días |
| Emails salientes (outbox) | 180 días |
| Tokens de recuperación/verificación y contadores de rate-limit | Al vencer |
| Auditoría | Se conserva (seguridad y reclamos) |
| Cuentas inactivas 3 años | Anonimizar lo no sujeto a conservación legal — **no automatizado todavía** |

## Pendiente (requiere a una persona, no código)
Revisión letrada de los textos; inscripción de la base en el Registro Nacional de Bases de Datos (AAIP); definir responsable, domicilio, jurisdicción y canal de derechos ARCO; contratos con proveedores (hosting, email, IA) y evaluación de transferencias internacionales; protocolo de respuesta a incidentes de seguridad; política de cookies si se agregan analíticas.
