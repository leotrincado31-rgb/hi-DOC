import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { logout } from '@/modules/auth/actions';
import { FeedbackLink } from './FeedbackLink';
import { Icon, type IconName } from './Icon';
import { SideNav, type NavGroup } from './SideNav';

export function Shell({ nav, name, area, sub, children }: { nav: NavGroup[]; name: string; area: string; sub?: string; children: ReactNode }) {
  const initials = name.split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  return (
    <>
    {process.env.PILOT_MODE === '1' && <div role="note" className="bg-amber-100 px-3 py-1.5 text-center text-xs font-medium text-amber-900">Versión piloto: estamos probando HI DOC!. Si algo falla o te falta algo, usá «Enviar sugerencia».</div>}
    <div className="min-h-screen md:flex">
      <aside className="flex flex-col bg-gradient-to-b from-[#0A1930] to-[#0C2140] text-[#C3CEE3] md:sticky md:top-0 md:h-screen md:w-[244px] md:shrink-0 md:overflow-y-auto md:px-3.5 md:py-5">
        <div className="flex items-center justify-between p-4 md:mb-1 md:block md:px-2.5 md:py-1"><Logo light /><span className="rounded-md bg-white/10 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-teal-400 md:mt-3 md:inline-block">{area}</span></div>
        <SideNav groups={nav} />
        <div className="hidden items-center gap-2.5 rounded-xl bg-white/5 p-3 md:mt-4 md:flex">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-teal-500 to-[#0A9FE0] text-xs font-bold text-[#06182E]">{initials}</div>
          <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold text-white">{name}</p>{sub && <p className="truncate text-[11.5px] text-[#8C9BB8]">{sub}</p>}</div>
          <form action={logout}><button title="Cerrar sesión" aria-label="Cerrar sesión" className="grid h-8 w-8 place-items-center rounded-lg text-[#8C9BB8] hover:bg-white/10 hover:text-white"><Icon name="logout" size={16} /></button></form>
        </div>
      </aside>
      <FeedbackLink />
      <main className="min-w-0 flex-1 p-4 md:p-8"><div className="mx-auto max-w-[1180px]">{children}
        <form action={logout} className="mt-10 md:hidden"><button className="text-xs font-semibold text-brand-600">Cerrar sesión</button></form>
      </div></main>
    </div>
    </>
  );
}
/** Tarjeta de indicador (KPI) compartida por los paneles. */
export function Kpi({ label, value, icon, hint, tone = 'blue' }: { label: string; value: ReactNode; icon: IconName; hint?: string; tone?: 'blue' | 'teal' | 'amber' }) {
  const t = { blue: 'bg-brand-50 text-brand-500', teal: 'bg-teal-500/10 text-teal-600', amber: 'bg-[#FFF1E6] text-[#B4540A]' }[tone];
  return (<div className="card !p-4"><div className="flex items-center justify-between text-[12.5px] font-medium text-slate-500">{label}<span className={`grid h-[30px] w-[30px] place-items-center rounded-[9px] ${t}`}><Icon name={icon} size={16} /></span></div>
    <p className="num mt-2 text-[32px] font-bold leading-none tracking-[-0.03em] text-ink">{value}</p>{hint && <p className="mt-2 text-xs font-medium text-slate-500">{hint}</p>}</div>);
}
/** Panel con encabezado (listas, agenda, etc.). */
export function Panel({ title, sub, action, children, className = '' }: { title: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (<section className={`overflow-hidden rounded-xl2 border border-slate-200 bg-white ${className}`}><div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="text-[15px] font-bold tracking-[-0.01em] text-ink">{title}</h2>{sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}</div>{action}</div>{children}</section>);
}
export const PageTitle = ({ title, sub }: { title: string; sub?: string }) => (
  <header className="mb-6"><h1 className="text-[27px] font-bold leading-tight tracking-[-0.03em] text-ink">{title}</h1>{sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}</header>
);
export const fmtDateTime = (d: Date) => new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);
export const fmtTime = (d: Date) => new Intl.DateTimeFormat('es-AR', { timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);
export const money = (n: number | null | undefined, cur = 'ARS') => n == null ? '—' : new Intl.NumberFormat('es-AR', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n);
