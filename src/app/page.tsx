import Link from 'next/link';
import { PublicHeader } from '@/components/PublicHeader';
import { Icon, type IconName } from '@/components/Icon';

const FEATS: [IconName, string, string][] = [
  ['search', 'Encontrá médicos cerca', 'Buscá por especialidad, distancia, cobertura y disponibilidad. Mapa y listado.'],
  ['cal', 'Turnos sin fricción', 'Reservá desde el perfil del médico. Sin superposiciones ni llamados.'],
  ['video', 'Videoconsulta integrada', 'Sala de espera, chat y consentimiento registrado. Sin instalar nada.'],
  ['lock', 'Historia clínica segura', 'Notas cifradas, acceso sólo con tu autorización y auditoría de cada lectura.'],
  ['star', 'Opiniones verificadas', 'Sólo opinan pacientes con una consulta real. Anónimas y moderadas.'],
  ['spark', 'HI DOC! AI para médicos', 'Copiloto clínico opcional: se activa sólo cuando el profesional lo decide.'],
];
export default function Home() {
  return (
    <div>
      <section className="relative overflow-hidden bg-[radial-gradient(120%_80%_at_80%_0%,#0F3A63_0%,#0A1930_55%)] text-white">
        <span className="pointer-events-none absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(25,211,181,.22),transparent_70%)]" />
        <PublicHeader dark />
        <div className="relative mx-auto max-w-6xl px-4 pb-24 pt-16 md:pt-24">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/[.12] px-3 py-1 text-xs font-semibold uppercase tracking-[0.08em] text-teal-500">Salud digital · Argentina y Latinoamérica</span>
          <h1 className="mt-5 max-w-3xl text-[44px] font-bold leading-[1.04] tracking-[-0.04em] md:text-[68px]">Tu médico, a un clic.<br /><span className="text-teal-500">Tu historia clínica, en orden.</span></h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#AFC0DB]">Reservá turnos, hacé videoconsultas y tené tu salud ordenada. Para profesionales: agenda, historia clínica y un copiloto de IA que trabaja a tu lado.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/medicos" className="btn-accent px-6 py-3">Buscar un médico</Link>
            <Link href="/registro" className="btn border border-white/20 bg-white/5 px-6 py-3 text-white hover:bg-white/10">Soy profesional de la salud</Link></div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="max-w-xl text-3xl font-bold tracking-[-0.03em]">Todo el recorrido de la consulta, en un solo lugar</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATS.map(([i, t, d]) => <div key={t} className="card"><span className="grid h-10 w-10 place-items-center rounded-[10px] bg-brand-50 text-brand-500"><Icon name={i} size={19} /></span><h3 className="mt-4 font-bold tracking-[-0.01em]">{t}</h3><p className="mt-1.5 text-sm leading-relaxed text-slate-500">{d}</p></div>)}</div>
      </section>
      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">© 2026 HI DOC! · No reemplaza la atención médica de urgencia: ante una emergencia llamá al 107 (SAME).</footer>
    </div>
  );
}
