import Link from 'next/link';
import { db } from '@/lib/db';
import { Logo } from '@/components/Logo';
import { money } from '@/components/Shell';
import type { PlanLimits } from '@/modules/billing/limits';
export const metadata = { title: 'Planes y precios' };
export const dynamic = 'force-dynamic';

export default async function Precios() {
  const plans = await db.plan.findMany({ where: { active: true }, orderBy: { priceMonthly: 'asc' } });
  return (
    <main className="mx-auto max-w-5xl p-4"><div className="py-4"><Logo /></div>
      <h1 className="mt-8 text-center text-3xl font-extrabold text-brand-900">Planes para profesionales</h1>
      <p className="mt-2 text-center text-slate-500">Los pacientes usan HI DOC! gratis. Precios y límites configurables desde el panel de administración.</p>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {plans.map((p) => { const l = p.limits as unknown as PlanLimits; return (
          <div key={p.id} className={`card ${p.code === 'PREMIUM' ? 'ring-2 ring-brand-500' : ''}`}>
            <h2 className="text-lg font-bold text-brand-900">{p.name}</h2>
            <p className="mt-2 text-3xl font-extrabold">{p.priceMonthly === 0 ? 'Gratis' : money(p.priceMonthly, p.currency)}<span className="text-sm font-medium text-slate-500">{p.priceMonthly ? ' /mes' : ''}</span></p>
            <ul className="mt-4 space-y-2 text-sm text-slate-600">
              <li>✓ Perfil, agenda y gestión de pacientes</li><li>✓ Historia clínica digital</li>
              <li>✓ {Math.round(l.storageMb / 1000 * 10) / 10} GB de documentos</li><li>✓ {Math.round(l.videoMinutesMonthly / 60)} h de videoconsulta / mes</li>
              <li className={l.aiEnabled ? 'font-semibold text-brand-700' : 'text-slate-400'}>{l.aiEnabled ? '✓ HI DOC! AI (copiloto clínico)' : '✗ HI DOC! AI'}</li></ul>
            <Link href="/registro" className={`mt-6 w-full ${p.code === 'PREMIUM' ? 'btn-accent' : 'btn-ghost'}`}>Empezar</Link>
          </div>); })}
      </div>
      <p className="mt-8 text-center text-xs text-slate-400">Cobro de suscripciones: integración con medios de pago preparada (Etapa 5). Aún no se procesan pagos.</p>
    </main>
  );
}
