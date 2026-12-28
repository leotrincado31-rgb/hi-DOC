import Link from 'next/link';
import { db } from '@/lib/db';
import { PublicHeader } from '@/components/PublicHeader';
import { Icon } from '@/components/Icon';
import { money } from '@/components/Shell';
import type { PlanLimits } from '@/modules/billing/limits';
export const metadata = { title: 'Planes y precios' };
export const dynamic = 'force-dynamic';

export default async function Precios() {
  const plans = await db.plan.findMany({ where: { active: true }, orderBy: { priceMonthly: 'asc' } });
  return (<><PublicHeader />
    <main className="mx-auto max-w-5xl px-4 pb-16 pt-14">
      <h1 className="text-center text-[34px] font-bold tracking-[-0.035em]">Planes para profesionales</h1>
      <p className="mx-auto mt-2 max-w-lg text-center text-slate-500">Los pacientes usan HI DOC! gratis. Empezá con el plan Free y pasá a Premium cuando lo necesites.</p>
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {plans.map((p) => { const l = p.limits as unknown as PlanLimits; const hi = p.code === 'PREMIUM';
          const row = (ok: boolean, t: string) => <li className={`flex items-start gap-2 ${ok ? '' : 'text-slate-400'}`}><Icon name="check" size={16} className={`mt-0.5 shrink-0 ${ok ? (hi ? 'text-teal-500' : 'text-teal-600') : 'text-slate-300'}`} />{t}</li>;
          return (<div key={p.id} className={`relative rounded-xl2 p-6 ${hi ? 'border border-[#14335A] bg-[radial-gradient(120%_90%_at_100%_0%,#0F3A63_0%,#0A1930_55%)] text-white shadow-pop' : 'border border-slate-200 bg-white'}`}>
            {hi && <span className="absolute right-5 top-5 rounded-md bg-teal-500 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#04223A]">Recomendado</span>}
            <h2 className="text-lg font-bold">{p.name}</h2>
            <p className="num mt-3 text-4xl font-bold tracking-[-0.04em]">{p.priceMonthly === 0 ? 'Gratis' : money(p.priceMonthly, p.currency)}<span className={`text-sm font-medium tracking-normal ${hi ? 'text-[#9FB0CE]' : 'text-slate-500'}`}>{p.priceMonthly ? ' /mes' : ''}</span></p>
            <ul className={`mt-6 space-y-2.5 text-sm ${hi ? 'text-[#D3DCEC]' : 'text-slate-600'}`}>
              {row(true, 'Perfil, agenda y gestión de pacientes')}{row(true, 'Historia clínica digital')}{row(true, `${Math.round((l.storageMb / 1000) * 10) / 10} GB de documentos`)}{row(true, `${Math.round(l.videoMinutesMonthly / 60)} h de videoconsulta / mes`)}{row(!!l.aiEnabled, 'HI DOC! AI (copiloto clínico)')}{row(!!l.aiEnabled, 'Resumen de historia clínica')}{row(!!l.aiEnabled, 'Transcripción de consulta y videoconsulta (con tu cuenta de audio)')}{row(!!l.aiEnabled, 'Asistente de agenda por texto o voz')}</ul>
            <Link href="/registro" className={`mt-7 w-full ${hi ? 'btn-accent' : 'btn-ghost'}`}>Empezar</Link></div>); })}
      </div>
    </main></>);
}
