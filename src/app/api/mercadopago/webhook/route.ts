import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { syncPayment } from '@/modules/mercadopago/service';

/**
 * Aviso de pago de Mercado Pago. No se confía en su contenido: sólo se toma el número de pago y se consulta
 * a la API con el token del profesional. Por eso un aviso falso no puede registrar nada.
 */
export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const doctorId = q.get('d') ?? '';
  const body = await req.json().catch(() => null) as { type?: string; data?: { id?: unknown } } | null;
  const type = q.get('type') ?? q.get('topic') ?? body?.type;
  const id = String(q.get('data.id') ?? q.get('id') ?? body?.data?.id ?? '');
  if (type !== 'payment' || !/^[a-z0-9]{10,40}$/i.test(doctorId) || !/^\d{1,20}$/.test(id)) return NextResponse.json({ ignored: true });
  if (!rateLimit(`mp-hook:${doctorId}`, 120, 60_000)) return new NextResponse('Demasiadas solicitudes', { status: 429 });
  try { return NextResponse.json({ result: await syncPayment(doctorId, id) }); }
  catch { return new NextResponse('Reintentar', { status: 502 }); } // Mercado Pago vuelve a avisar
}
