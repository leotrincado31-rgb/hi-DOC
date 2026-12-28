# Agenda y pacientes del profesional

- **Alta de paciente** (`/doctor/pacientes/nuevo`): la ficha queda sin cuenta. No se puede iniciar sesión con ella y el email sólo recibe avisos. No vincula cuentas existentes.
- **Turnos a mano** (`/doctor/agenda/nuevo`) y **reprogramación** desde el turno: sólo en horarios libres de la agenda (sin sobreturnos, con 30 minutos de anticipación).
- **Agenda por día** con contadores por estado, e **historial** de cada turno (cambios y avisos).
- Un paciente sin cuenta no puede recibir turnos de videoconsulta.

## Actualizar una instalación existente
Columnas nuevas en `Patient`: correr `npm run db:push && npm run db:constraints`.
Los bloqueos de agenda creados antes de este cambio en un servidor en UTC quedaron corridos 3 horas: borrarlos y volver a cargarlos.

## Pendiente
- Si el paciente se registra después por su cuenta, queda una ficha duplicada (falta un flujo para unirlas).
- Revisión legal del alta hecha por el profesional y de su consentimiento.
