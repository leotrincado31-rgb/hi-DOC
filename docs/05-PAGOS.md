# 05 · Pagos y suscripciones (Etapa 5)

## Estado: SIMULADOR. No se cobra dinero real.
Decisión: Mercado Pago (sandbox) y PayPal quedan **sin conectar** hasta probarlos bien. Todo el flujo de negocio ya funciona contra un proveedor simulado y la pantalla de pago dice «SIMULADOR — NO SE COBRA NADA».

## Qué hace
- `/doctor/plan`: plan actual, uso del mes (video, tokens IA) contra límites, contratar/cancelar/reactivar, historial.
- Estados: alta aprobada → `ACTIVE` +1 mes; renovación extiende desde el vencimiento; cobro fallido en renovación → `PAST_DUE` con **7 días de gracia**; cancelar conserva acceso hasta fin de período (sin gracia); luego vuelve a límites de Free. Se evalúa en cada lectura (`limitsFor`), y `GET /api/cron/billing` (Bearer `CRON_SECRET`) lo persiste.
- Webhooks `/api/billing/webhook/[provider]`: firma HMAC-SHA256 (`x-signature`), idempotente por `(proveedor, eventId)` (tabla `BillingEvent`). Proveedores no implementados → 501.
- Seguridad: en producción el simulador está **deshabilitado** salvo `BILLING_ALLOW_SIMULATOR=1` (daría planes gratis).
- Plan Clínicas: «contactanos» (no contratable online).

## Cómo conectar Mercado Pago / PayPal (pendiente)
1. Implementar `BillingProvider` (`src/modules/billing/provider.ts`): `createCheckoutUrl` (preapproval de MP / subscription de PayPal con `external_reference = checkout.id`) y registrarlo en `getBillingProvider()`.
2. Agregar su verificador de firma en el route del webhook y mapear sus eventos a `applyBillingEvent` (`PAYMENT_SUCCEEDED|PAYMENT_FAILED|SUBSCRIPTION_CANCELED`, con `checkoutId` o `subscriptionRef`).
3. Probar en sandbox, con claves sólo en variables de entorno del servidor. Verificar facturación (AFIP) con contador: **no implementada**.
