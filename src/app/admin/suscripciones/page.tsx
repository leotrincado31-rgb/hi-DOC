import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle } from '@/components/Shell';
export const metadata = { title: 'Suscripciones' };
export default async function Subs() {
  await requireRole('ADMIN');
  const [subs, pays] = await Promise.all([
    db.subscription.findMany({ include: { plan: true, doctor: { include: { user: true } } }, orderBy: { createdAt: 'desc' }, take: 100 }),
    db.payment.findMany({ orderBy: { createdAt: 'desc' }, take: 50, include: { subscription: { include: { doctor: { include: { user: true } } } } } })]);
  return (<><PageTitle title="Suscripciones" sub="Los pagos con proveedor «simulator» son de prueba." />
    <section className="card overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th>Profesional</th><th>Plan</th><th>Estado</th><th>Vence</th><th>Proveedor</th></tr></thead><tbody>
      {subs.map((s) => <tr key={s.id}><td>{`${s.doctor.user.firstName} ${s.doctor.user.lastName}`}</td><td>{s.plan.name}</td><td>{s.status}{s.cancelAtPeriodEnd ? ' (cancela)' : ''}</td><td>{s.currentPeriodEnd?.toLocaleDateString('es-AR') ?? '—'}</td><td>{s.provider ?? '—'}</td></tr>)}</tbody></table></section>
    <section className="card mt-4 overflow-x-auto"><h2 className="font-bold text-brand-900">Últimos pagos</h2><table className="mt-2 w-full text-sm"><tbody>
      {pays.map((p) => <tr key={p.id}><td>{p.createdAt.toLocaleString('es-AR')}</td><td>{`${p.subscription.doctor.user.firstName} ${p.subscription.doctor.user.lastName}`}</td><td>${p.amount.toLocaleString('es-AR')}</td><td>{p.status}</td></tr>)}</tbody></table></section></>);
}
