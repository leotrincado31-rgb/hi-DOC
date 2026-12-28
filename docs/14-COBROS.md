# Cobros en el consultorio

- En cada turno: valor de la consulta (en pesos enteros; propone el del perfil), pagos parciales y medio de pago.
- No permite cobrar más que el saldo, ni aunque se envíe dos veces a la vez.
- Los cobros no se borran: se anulan con motivo y quedan a la vista, en el turno y en su historial.
- La agenda muestra quién debe y lo cobrado cada día por medio de pago.
- Al firmar una consulta se ofrece cobrar.

Es un registro interno: no mueve dinero (Mercado Pago no está integrado) ni emite factura (ARCA no está integrado).
No hay reporte mensual ni exportación.

## Actualizar una instalación existente
Tabla `Collection` y columna `Appointment.fee`: correr `npm run db:push && npm run db:constraints`.
