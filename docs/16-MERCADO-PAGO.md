# Pago online de turnos con Mercado Pago (Checkout Pro)

## Cómo funciona
- Cada profesional conecta **su** cuenta en «Mercado Pago» pegando su Access Token (se guarda cifrado). El dinero entra en su cuenta.
- El paciente paga desde «Mis turnos», o el consultorio copia un link desde el turno (sirve para pacientes sin cuenta).
- El cobro se registra solo cuando la API de Mercado Pago confirma el pago. Devoluciones y contracargos lo anulan.
- «Verificar pago» consulta a Mercado Pago si no llegó el aviso.
- A Mercado Pago no viajan datos del paciente: sólo «Consulta con Dr/a. …» y el importe.

## Requisitos
- `APP_URL` pública con https: sin ella no hay aviso automático ni regreso (queda «Verificar pago»).
- `npm run db:push && npm run db:constraints` al actualizar.
- Los cambios de `FIELD_ENCRYPTION_KEYS` deben conservar las claves viejas, o habrá que reconectar la cuenta.

## Límites
- No se devuelve dinero desde HI DOC!: se hace en Mercado Pago.
- Cancelar un turno pagado no devuelve el dinero.
- El turno se puede reservar sin pagar (no hay seña obligatoria).
- Se conecta con token; para muchos profesionales conviene pasar a OAuth.
- Probado contra un Mercado Pago simulado: **falta la prueba con cuentas de prueba reales**.
- La Política de Privacidad debe mencionar a Mercado Pago (revisión legal).
