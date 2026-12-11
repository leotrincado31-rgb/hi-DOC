import { Logo } from './Logo';
import { Icon, type IconName } from './Icon';
const POINTS: [IconName, string, string][] = [
  ['lock', 'Historia clínica cifrada', 'Sólo accede quien vos autorizás, y cada lectura queda auditada.'],
  ['video', 'Videoconsulta integrada', 'Sala de espera, chat y consentimiento registrado.'],
  ['spark', 'HI DOC! AI opcional', 'Un copiloto que el profesional activa sólo cuando quiere.'],
];
/** Pantalla de acceso: panel de marca a la izquierda (desktop) y formulario a la derecha. */
export function AuthShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <main className="min-h-screen lg:grid lg:grid-cols-[minmax(380px,0.9fr)_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-b from-[#0A1930] to-[#0C2140] p-10 text-white lg:flex lg:flex-col">
        <span className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(25,211,181,.22),transparent_70%)]" />
        <Logo light />
        <div className="relative mt-auto">
          <h2 className="max-w-sm text-[34px] font-bold leading-[1.1] tracking-[-0.035em]">La consulta, ordenada de punta a punta.</h2>
          <ul className="mt-8 space-y-5">{POINTS.map(([i, t, d]) => <li key={t} className="flex gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-white/[.07] text-teal-500"><Icon name={i} size={17} /></span><div><p className="text-sm font-semibold">{t}</p><p className="text-[13px] text-[#9FB0CE]">{d}</p></div></li>)}</ul>
        </div>
        <p className="relative mt-10 text-xs text-[#6A7B9C]">Ante una emergencia llamá al 107 (SAME).</p>
      </aside>
      <section className="grid place-items-center px-4 py-10">
        <div className={`w-full ${wide ? 'max-w-md' : 'max-w-sm'}`}><div className="mb-7 lg:hidden"><Logo /></div>{children}</div>
      </section>
    </main>
  );
}
