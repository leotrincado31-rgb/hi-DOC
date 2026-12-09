import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle } from '@/components/Shell';
import { updatePlan } from '@/modules/admin/actions';
import type { PlanLimits } from '@/modules/billing/limits';
export default async function Planes() {
  await requireRole('ADMIN');
  const plans = await db.plan.findMany({ orderBy: { priceMonthly: 'asc' } });
  return (<><PageTitle title="Planes y límites" sub="Los cambios se aplican de inmediato, sin modificar código." />
    <div className="space-y-4">{plans.map((p) => { const l = p.limits as unknown as PlanLimits; return (
      <form key={p.id} action={updatePlan} className="card grid gap-3 sm:grid-cols-6"><input type="hidden" name="id" value={p.id} /><div className="sm:col-span-5 font-bold text-brand-900">{p.name} <span className="text-xs text-slate-400">({p.code})</span></div>
        {([['priceMonthly', 'Precio mensual', p.priceMonthly], ['storageMb', 'Almacenamiento (MB)', l.storageMb], ['videoMinutesMonthly', 'Video (min/mes)', l.videoMinutesMonthly], ['maxDocsPerMonth', 'Docs/mes', l.maxDocsPerMonth], ['aiTokensMonthly', 'Tokens IA/mes', l.aiTokensMonthly ?? 0]] as const).map(([n, t, v]) => <div key={n}><label className="label">{t}</label><input name={n} type="number" min="0" defaultValue={v} className="input" /></div>)}
        <div className="flex flex-col justify-end gap-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" name="aiEnabled" defaultChecked={l.aiEnabled} /> HI DOC! AI</label><button className="btn-primary">Guardar</button></div></form>); })}</div></>);
}
