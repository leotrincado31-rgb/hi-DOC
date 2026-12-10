import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { limitsFor, DEFAULT_AI_TOKENS } from '@/modules/billing/limits';
import { isPaidActive, GRACE_DAYS } from '@/modules/billing/service';
import { getBillingProvider } from '@/modules/billing/provider';
import { PageTitle } from '@/components/Shell';
import { startCheckout, cancelSubscription, resumeSub } from '@/modules/billing/actions';
export const metadata = { title: 'Mi plan' };
const fmt = (n: number, c: string) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(n);

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ pago?: string; error?: string }> }) {
  const sp = await searchParams;
  const { doctor } = await currentDoctor();
  const period = new Date().toISOString().slice(0, 7);
  const [lim, plans, sub, usage] = await Promise.all([
    limitsFor(doctor.id), db.plan.findMany({ where: { active: true, audience: 'DOCTOR' }, orderBy: { priceMonthly: 'asc' } }),
    db.subscription.findUnique({ where: { doctorId: doctor.id }, include: { plan: true, payments: { orderBy: { createdAt: 'desc' }, take: 10 } } }),
    db.usageCounter.findMany({ where: { doctorId: doctor.id, period } })]);
  const u = (m: string) => Number(usage.find((x) => x.metric === m)?.value ?? 0);
  const paid = !!sub && isPaidActive(sub);
  const current = paid ? sub!.plan : plans.find((p) => p.code === 'FREE');
  let simulated = false; try { simulated = getBillingProvider().simulated; } catch {}
  const meters: [string, number, number, string][] = [
    ['Videoconsulta (min/mes)', u('video_minutes'), lim.videoMinutesMonthly, 'min'],
    ...(lim.aiEnabled ? [['HI DOC! AI (tokens/mes)', u('ai_tokens'), lim.aiTokensMonthly ?? DEFAULT_AI_TOKENS, 'tokens'] as [string, number, number, string]] : [])];
  const until = sub?.currentPeriodEnd?.toLocaleDateString('es-AR');
  const renewal = until ? `Próxima renovación: ${until}.` : 'Plan asignado sin fecha de vencimiento.';
  return (<><PageTitle title="Mi plan" sub="Plan actual, uso del mes y facturación." />
    {simulated && <div role="note" className="mb-4 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-900"><b>MODO SIMULADOR:</b> los pagos no son reales, no se cobra nada. Mercado Pago y PayPal se conectarán después de probarlos.</div>}
    {sp.pago === 'ok' && <p role="status" className="mb-3 rounded-xl bg-teal-50 p-3 text-sm text-teal-800">Pago registrado: tu plan quedó activo.</p>}
    {sp.pago === 'fallido' && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">El pago fue rechazado. Tu plan no cambió.</p>}
    {sp.error && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{sp.error}</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card"><h2 className="font-bold text-brand-900">Plan actual: {current?.name ?? 'Free'}</h2>
        {sub && paid && <p className="mt-1 text-sm text-slate-600">{sub.cancelAtPeriodEnd ? `Cancelado: activo hasta el ${until}.` : sub.status === 'PAST_DUE' ? `Cobro pendiente. Tenés ${GRACE_DAYS} días de gracia desde ${until}.` : renewal}</p>}
        {sub && !paid && sub.plan.code !== 'FREE' && <p className="mt-1 text-sm text-red-700">Tu suscripción venció; volviste a los límites de Free.</p>}
        <div className="mt-4 space-y-3">{meters.map(([l, v, max, unit]) => { const pct = max > 0 ? Math.min(100, Math.round((v / max) * 100)) : 100;
          return <div key={l}><div className="flex justify-between text-xs"><span>{l}</span><span>{v.toLocaleString('es-AR')} / {max.toLocaleString('es-AR')} {unit}</span></div>
            <div className="mt-1 h-2 rounded-full bg-slate-100" role="progressbar" aria-label={l} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div className={`h-2 rounded-full ${pct >= 90 ? 'bg-red-500' : 'bg-teal-500'}`} style={{ width: `${pct}%` }} /></div></div>; })}
          <p className="text-xs text-slate-500">HI DOC! AI: {lim.aiEnabled ? 'incluida' : 'no incluida en tu plan'}.</p></div>
        {paid && <div className="mt-4">{sub!.cancelAtPeriodEnd
          ? <form action={resumeSub}><button className="btn-accent">Reactivar renovación</button></form>
          : <form action={cancelSubscription}><button className="text-sm text-red-600 underline">Cancelar suscripción (conservás el acceso hasta fin del período)</button></form>}</div>}
      </section>
      <section className="card"><h2 className="font-bold text-brand-900">Planes disponibles</h2>
        <ul className="mt-3 space-y-3">{plans.map((p) => { const isCur = current?.id === p.id; const l = p.limits as Record<string, unknown>;
          return <li key={p.id} className="rounded-xl border border-slate-200 p-3"><div className="flex items-center justify-between"><b>{p.name}</b><span className="text-sm">{p.priceMonthly ? `${fmt(p.priceMonthly, p.currency)}/mes` : 'Gratis'}</span></div>
            <p className="text-xs text-slate-500">{l.aiEnabled ? 'Con HI DOC! AI · ' : ''}{String(l.videoMinutesMonthly)} min de video/mes</p>
            {isCur ? <p className="mt-2 text-xs font-semibold text-teal-700">Tu plan actual</p>
              : p.priceMonthly <= 0 ? null : p.code === 'CLINIC' ? <p className="mt-2 text-xs text-slate-600">Para clínicas: contactanos.</p>
              : <form action={startCheckout} className="mt-2"><input type="hidden" name="plan" value={p.code} /><button className="btn-accent">{paid ? 'Cambiar a' : 'Contratar'} {p.name}</button></form>}</li>; })}</ul></section>
    </div>
    {sub && sub.payments.length > 0 && <section className="card mt-4"><h2 className="font-bold text-brand-900">Historial de pagos</h2>
      <table className="mt-2 w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th>Fecha</th><th>Monto</th><th>Estado</th></tr></thead><tbody>
        {sub.payments.map((p) => <tr key={p.id}><td>{p.createdAt.toLocaleDateString('es-AR')}</td><td>{fmt(p.amount, p.currency)}</td><td>{p.status}{simulated && ' (simulado)'}</td></tr>)}</tbody></table></section>}
  </>);
}
