# Secretaría, reprogramación por el paciente e importación

## Secretaría (`/doctor/equipo`)
- El profesional invita con un enlace de un solo uso (7 días). Hasta 5 usuarios; cada uno ve la agenda de ese profesional.
- **Puede:** ver la agenda, dar, reprogramar, confirmar y cancelar turnos, marcar ausentes, cargar y editar datos de contacto, y registrar cobros.
- **No puede:** ver historias, consultas, documentos, IA ni asistente; dar un turno por atendido; anular cobros; cambiar un valor ya cargado; bloquear horarios.
- Ve el motivo del turno, porque es dato de agenda.
- Quitar el acceso tiene efecto inmediato.

## Paciente
Desde «Mis turnos» reprograma dentro de la misma modalidad, en los próximos 30 días. El profesional recibe un aviso.

## Importar pacientes (`/doctor/pacientes/importar`)
CSV de hasta 500 filas (separado por `;`, `,` o tabulación). «Revisar sin importar» muestra qué se crearía. Ante la duda (mismo nombre sin dato que los distinga) no crea.

## Actualizar una instalación existente
Rol `SECRETARY` y tabla `Secretary`: correr `npm run db:push && npm run db:constraints`.

## Pendiente
Revisión legal de la Política de Privacidad y del compromiso de confidencialidad de la secretaría.
