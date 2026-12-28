import { db } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { syncPayment } from '@/modules/mercadopago/service';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Resultado del pago', robots: { index: false } };

/** Vuelta desde Mercado Pago. Es pública (quien paga puede no tener cuenta) y no muestra datos del turno. */
export default async function Resultado({ searchParams }: { searchParams: Promise<{ c?: string; payment_id?: string }> }) {
  const { c = '', payment_id = '' } = await searchParams;
  const charge = /^hd_[0-9a-f]{32}$/.test(c) ? await db.mpCharge.findUnique({ where: { id: c }, include: { appointment: { select: { doctorId: true } } } }) : null;
  let result = 'unknown';
  if (charge && rateLimit(`mp-back:${charge.id}`, 10, 60_000)) result = await syncPayment(charge.appointment.doctorId, payment_id).catch(() => 'unknown');
  const [title, text] = result === 'paid' ? ['Pago acreditado', 'Ya quedó registrado en tu turno.']
    : ['Todavía no vemos el pago confirmado', 'Si pagaste, puede tardar unos minutos en acreditarse. No pagues de nuevo: consultá con el consultorio.'];
  return (<main className="mx-auto max-w-md px-4 py-16 text-center"><div className="card space-y-3"><h1 className="text-xl font-bold text-brand-900">{title}</h1><p className="text-sm text-slate-600">{text}</p><a href="/" className="btn-primary inline-block">Ir al inicio</a></div></main>);
}
