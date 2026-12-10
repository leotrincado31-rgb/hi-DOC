import { NextResponse } from 'next/server';
import { z } from 'zod';
import { applyBillingEvent } from '@/modules/billing/service';
import { verifySignature } from '@/modules/billing/provider';

const schema = z.object({ eventId: z.string().min(1).max(100), type: z.enum(['PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'SUBSCRIPTION_CANCELED']), checkoutId: z.string().optional(), subscriptionRef: z.string().optional() });

// Webhook de pagos. Cada proveedor real tendrá su propio verificador de firma; hoy sólo el simulador (HMAC con BILLING_WEBHOOK_SECRET).
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (provider !== 'simulator') return new NextResponse('Proveedor no implementado', { status: 501 });
  if (process.env.NODE_ENV === 'production' && process.env.BILLING_ALLOW_SIMULATOR !== '1') return new NextResponse('Deshabilitado', { status: 404 });
  const secret = process.env.BILLING_WEBHOOK_SECRET;
  if (!secret) return new NextResponse('BILLING_WEBHOOK_SECRET no configurado', { status: 503 });
  const raw = await req.text();
  if (!verifySignature(raw, req.headers.get('x-signature') ?? '', secret)) return new NextResponse('Firma inválida', { status: 401 });
  const p = schema.safeParse((() => { try { return JSON.parse(raw); } catch { return null; } })());
  if (!p.success) return new NextResponse('Evento inválido', { status: 400 });
  const r = await applyBillingEvent({ provider, ...p.data });
  return NextResponse.json(r); // 200 también en duplicados: el proveedor no debe reintentar
}
