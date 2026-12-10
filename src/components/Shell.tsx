import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { logout } from '@/modules/auth/actions';
import { FeedbackLink } from './FeedbackLink';

export function Shell({ nav, name, area, children }: { nav: [string, string][]; name: string; area: string; children: ReactNode }) {
  return (
    <>
    {process.env.PILOT_MODE === '1' && <div role="note" className="bg-amber-100 px-3 py-1.5 text-center text-xs font-medium text-amber-900">Versión piloto: estamos probando HI DOC!. Si algo falla o te falta algo, usá «Enviar sugerencia».</div>}
    <div className="min-h-screen md:flex">
      <aside className="border-b border-slate-200 bg-white md:min-h-screen md:w-60 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between p-4 md:block"><Logo /><span className="badge bg-brand-50 text-brand-700 md:mt-2">{area}</span></div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:px-3" aria-label="Principal">
          {nav.map(([href, label]) => (
            <Link key={href} href={href} className="whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-brand-50 hover:text-brand-800">{label}</Link>
          ))}
        </nav>
        <div className="hidden p-4 text-xs text-slate-500 md:block">
          <p className="mb-2 truncate font-medium text-slate-700">{name}</p>
          <form action={logout}><button className="text-brand-600 hover:underline">Cerrar sesión</button></form>
        </div>
      </aside>
      <FeedbackLink />
      <main className="flex-1 p-4 md:p-8"><div className="mx-auto max-w-5xl">{children}
        <form action={logout} className="mt-10 md:hidden"><button className="text-xs text-brand-600">Cerrar sesión</button></form>
      </div></main>
    </div>
    </>
  );
}
export const PageTitle = ({ title, sub }: { title: string; sub?: string }) => (
  <header className="mb-6"><h1 className="text-2xl font-bold tracking-tight text-brand-900">{title}</h1>{sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}</header>
);
export const fmtDateTime = (d: Date) => new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);
export const fmtTime = (d: Date) => new Intl.DateTimeFormat('es-AR', { timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);
export const money = (n: number | null | undefined, cur = 'ARS') => n == null ? '—' : new Intl.NumberFormat('es-AR', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n);
