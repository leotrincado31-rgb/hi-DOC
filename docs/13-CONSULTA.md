# Consulta

- **Guardado automático** 2 segundos después de dejar de escribir y al salir de la pantalla. Si la consulta cambió en otra pestaña, no la pisa y pide recargar (`Encounter.rev`).
- **En consulta:** al iniciar la consulta de un turno presencial de hoy. Al firmar pasa a «Atendido».
- **Signos vitales** con rangos de control e IMC, cifrados (`Encounter.vitalsEnc`, cubierto por `scripts/rotate-keys.ts`). Salen en la historia y en el PDF.
- **Diagnósticos:** presuntivo, confirmado o diferencial. Lo que agrega la IA entra como diferencial.
- Al firmar se ofrece dar el próximo turno o emitir un certificado.

## Actualizar una instalación existente
Columnas nuevas en `Encounter`: correr `npm run db:push && npm run db:constraints`.

Los rangos de los signos vitales sólo detectan errores de tipeo; no son valores de referencia clínica.
