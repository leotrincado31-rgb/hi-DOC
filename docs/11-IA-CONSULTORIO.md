# IA para el consultorio

Cuatro funciones del plan Premium. Ninguna escribe en la historia clínica sin que el profesional revise y confirme.

| Función | Dónde | Sin cuenta de IA conectada | Qué hace falta |
|---|---|---|---|
| Resumen de historia clínica (última consulta, último año, todo) | Ficha del paciente | Ordena lo ya registrado, sin redactar | Opcional: cuenta de IA en «IA y audio» |
| Transcripción de la videoconsulta y borrador | Sala virtual | Transcribe, pero **no arma el borrador desde habla natural** | Cuenta de transcripción; cuenta de IA para el borrador |
| Transcripción de la consulta presencial | Editor de consulta (HI DOC! AI) | Ya existía | Cuenta de transcripción |
| Asistente de agenda (texto o voz) | Menú «Asistente» | Entiende pedidos habituales | Voz: cuenta de transcripción. Emails: `RESEND_API_KEY` |

## Privacidad
- **Resumen:** con IA externa exige consentimiento del paciente (por médico, revocable en «Privacidad y accesos»). Se quitan nombre y documento y las fechas se corren antes de enviar. No se guarda.
- **Videoconsulta:** sólo el paciente puede autorizar, desde su pantalla. Puede retirar el permiso durante la llamada y se borra lo transcripto. El audio no se guarda.
- **Asistente:** toda modificación requiere confirmación. Si interviene la IA, se quitan antes los nombres de los pacientes reconocidos (la desidentificación de texto libre no es perfecta).

## Actualizar una instalación existente
Hay una columna nueva (`Appointment.callAi`): correr `npm run db:push && npm run db:constraints`.

## Pendiente antes de usar con pacientes reales
- Probar con claves reales de transcripción e IA: sólo se probó contra servicios simulados.
- Revisión legal de los textos de consentimiento y de los términos (la transcripción de videoconsultas es un tratamiento de datos nuevo).
- No incluido: subtítulos, grabación desde el celular con código QR, WhatsApp.
