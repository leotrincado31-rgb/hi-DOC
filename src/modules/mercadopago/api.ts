/** Llamadas a la API de Mercado Pago. El token es siempre el del profesional dueño del cobro. */
export class MpError extends Error { constructor(public status: number) { super(`Mercado Pago respondió ${status}`); } }

async function call<T>(token: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://api.mercadopago.com${path}`, {
    method: body ? 'POST' : 'GET', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new MpError(res.status);
  return res.json() as Promise<T>;
}

export type MpPayment = { id: number | string; status: string; external_reference?: string | null; transaction_amount: number; transaction_amount_refunded?: number; currency_id?: string; collector_id?: number | string };
export const getMe = (t: string) => call<{ id: number | string; nickname?: string }>(t, '/users/me');
export const getPayment = (t: string, id: string) => call<MpPayment>(t, `/v1/payments/${encodeURIComponent(id)}`);
export const searchPayments = (t: string, ref: string) => call<{ results?: MpPayment[] }>(t, `/v1/payments/search?external_reference=${encodeURIComponent(ref)}&sort=date_created&criteria=desc`).then((r) => r.results ?? []);
export const createPreference = (t: string, body: unknown) => call<{ id: string; init_point?: string; sandbox_init_point?: string }>(t, '/checkout/preferences', body);
