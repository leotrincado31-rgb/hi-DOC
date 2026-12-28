export const METHODS = ['CASH', 'DEBIT', 'CREDIT', 'TRANSFER', 'OTHER'] as const;
export type Method = (typeof METHODS)[number] | 'MERCADOPAGO'; // MERCADOPAGO no se carga a mano: lo registra la confirmación del pago
export const METHOD_LABEL: Record<Method, string> = { CASH: 'Efectivo', DEBIT: 'Débito', CREDIT: 'Crédito', TRANSFER: 'Transferencia', OTHER: 'Otro', MERCADOPAGO: 'Mercado Pago' };

/** Sólo pesos enteros. Acepta "15000" o "15.000"; rechaza decimales y negativos en vez de redondearlos. */
export function parseAmount(v: string): number | null {
  const s = v.trim().replace(/^\$\s*/, '');
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(s)) return null;
  const n = Number(s.replace(/\./g, ''));
  return n <= 100_000_000 ? n : null;
}

/** `fee` es null mientras no se cargó el valor del turno. */
export function balanceOf(fee: number | null, list: { amount: number; voidedAt: Date | null }[]) {
  const paid = list.reduce((t, c) => t + (c.voidedAt ? 0 : c.amount), 0);
  return { paid, due: fee == null ? null : Math.max(fee - paid, 0) };
}
