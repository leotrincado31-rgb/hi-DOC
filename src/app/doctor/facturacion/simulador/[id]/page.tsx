import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { getBillingProvider } from '@/modules/billing/provider';
import { simulatePayment } from '@/modules/billing/actions';
export const metadata = { title: 'Simulador de pago' };

export default async function Simulador({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { doctor } = await currentDoctor();
  if (!getBillingProvider().simulated) notFound();
  const c = await db.checkout.findUnique({ where: { id } });
  if (!c || c.doctorId !== doctor.id) notFound();
  if (c.status !== 'PENDING') redirect('/doctor/plan');
  const plan = await db.plan.findUniqueOrThrow({ where: { id: c.planId } });
  return (<main className="mx-auto max-w-md p-6"><div className="rounded-2xl border-4 border-amber-400 bg-amber-50 p-6 text-center">
    <p className="text-lg font-extrabold text-amber-900">SIMULADOR — NO SE COBRA NADA</p>
    <p className="mt-2 text-sm text-amber-900">Esta pantalla reemplaza a Mercado Pago/PayPal mientras se prueba el flujo. No ingreses datos de tarjeta.</p>
    <p className="mt-4 text-sm">Plan <b>{plan.name}</b> · ${plan.priceMonthly.toLocaleString('es-AR')} {plan.currency}/mes</p>
    <div className="mt-5 flex justify-center gap-3">
      <form action={simulatePayment}><input type="hidden" name="checkout" value={c.id} /><input type="hidden" name="result" value="approve" /><button className="btn-accent">Simular pago aprobado</button></form>
      <form action={simulatePayment}><input type="hidden" name="checkout" value={c.id} /><input type="hidden" name="result" value="reject" /><button className="rounded-xl border border-red-300 px-4 py-2 text-sm text-red-700">Simular rechazo</button></form></div></div></main>);
}
