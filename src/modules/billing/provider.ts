import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Proveedores de cobro. ESTADO: sólo el SIMULADOR está implementado (no mueve dinero).
 * Mercado Pago (preapproval) y PayPal (subscriptions) se agregan implementando `BillingProvider` y registrándolos en `getBillingProvider()`.
 */
export type BillingEventType = 'PAYMENT_SUCCEEDED' | 'PAYMENT_FAILED' | 'SUBSCRIPTION_CANCELED';
export type BillingEvent = { provider: string; eventId: string; type: BillingEventType; checkoutId?: string; subscriptionRef?: string };
export interface BillingProvider {
  readonly id: string; readonly simulated: boolean;
  /** Devuelve la URL a la que se redirige al profesional para pagar. */
  createCheckoutUrl(checkoutId: string): string;
}

export class BillingNotConfigured extends Error {}

const simulator: BillingProvider = { id: 'simulator', simulated: true, createCheckoutUrl: (id) => `/doctor/facturacion/simulador/${id}` };

export function getBillingProvider(name = process.env.BILLING_PROVIDER || 'simulator'): BillingProvider {
  if (name === 'simulator') {
    // Seguridad: en producción el simulador otorgaría planes pagos gratis, por eso exige habilitación explícita.
    if (process.env.NODE_ENV === 'production' && process.env.BILLING_ALLOW_SIMULATOR !== '1')
      throw new BillingNotConfigured('El cobro no está configurado. (El simulador está deshabilitado en producción.)');
    return simulator;
  }
  throw new BillingNotConfigured(`Proveedor de pagos "${name}" no implementado todavía. Disponibles: simulator.`);
}

/** Firma HMAC-SHA256 de los webhooks del simulador (mismo esquema que usan los proveedores reales). */
export const signBody = (raw: string, secret: string) => createHmac('sha256', secret).update(raw).digest('hex');
export function verifySignature(raw: string, given: string, secret: string) {
  const a = Buffer.from(signBody(raw, secret)), b = Buffer.from(given || '');
  return a.length === b.length && timingSafeEqual(a, b);
}
