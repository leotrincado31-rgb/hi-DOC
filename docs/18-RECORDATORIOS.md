# Recordatorios de turno

- **Email automático:** `vercel.json` llama a `/api/cron/reminders` una vez por día (13:00 UTC = 10 de la mañana en Argentina; en el plan gratuito puede demorar hasta una hora). Avisa los turnos del día siguiente, una vez por turno y horario. Requiere `RESEND_API_KEY`, `MAIL_FROM` y `CRON_SECRET` (texto al azar, 16+ caracteres). Sin `CRON_SECRET` la ruta responde 401 y no sale nada.
- **WhatsApp:** Agenda → Recordatorios. El botón abre `wa.me` con el mensaje escrito; lo envía una persona, desde el número abierto en ese dispositivo. HI DOC! registra que se abrió, no que se envió.
- **Número del consultorio** (`Doctor.whatsapp`): se incluye en el recordatorio por email. No envía mensajes por sí mismo.
- Los mensajes nunca incluyen el motivo ni datos clínicos.
- **PLANIFICADO:** envío automático por WhatsApp desde el número de cada consultorio (API oficial de Meta) y asistente de turnos.
