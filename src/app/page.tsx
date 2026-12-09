import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { getSession } from '@/lib/session';

export default async function Home() {
  const s = await getSession();
  const home = s?.role === 'DOCTOR' ? '/doctor' : s?.role === 'PATIENT' ? '/paciente' : s ? '/admin' : '/login';
  const feats: [string, string][] = [
    ['Encontrá médicos cerca', 'Buscá por especialidad, distancia, obra social y disponibilidad. Mapa y listado.'],
    ['Turnos sin fricción', 'Reservá desde el perfil del médico. Sin superposiciones ni llamados.'],
    ['Historia clínica segura', 'Notas cifradas, acceso sólo con tu autorización y auditoría de cada lectura.'],
    ['HI DOC! AI para médicos', 'Copiloto clínico que se activa sólo cuando el profesional lo decide. (Próximamente)'],
  ];
  return (
    <div>
      <header className="mx-auto flex max-w-6xl items-center justify-between p-4"><Logo />
        <nav className="flex items-center gap-2 text-sm font-semibold">
          <Link href="/medicos" className="px-3 py-2 text-slate-600">Buscar médicos</Link><Link href="/precios" className="px-3 py-2 text-slate-600">Precios</Link>
          <Link href={home} className="btn-primary">{s ? 'Mi panel' : 'Ingresar'}</Link></nav></header>
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 text-center md:pt-24">
        <span className="badge bg-teal-500/10 text-teal-600">Salud digital para Argentina y Latinoamérica</span>
        <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold tracking-tight text-brand-900 md:text-6xl">Tu médico, <span className="bg-gradient-to-r from-brand-500 to-teal-500 bg-clip-text text-transparent">a un clic</span>.</h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-slate-600">Reservá turnos, hacé videoconsultas y tené tu historia clínica ordenada. Para profesionales: agenda, historia clínica y un copiloto de IA que trabaja a tu lado.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/medicos" className="btn-accent px-6 py-3">Buscar un médico</Link>
          <Link href="/registro" className="btn-ghost px-6 py-3">Soy profesional de la salud</Link></div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-20 sm:grid-cols-2 lg:grid-cols-4">
        {feats.map(([t, d]) => <div key={t} className="card"><h3 className="font-bold text-brand-900">{t}</h3><p className="mt-2 text-sm text-slate-600">{d}</p></div>)}
      </section>
      <footer className="border-t border-slate-200 py-8 text-center text-xs text-slate-500">© 2026 HI DOC! · HI DOC! no reemplaza la atención médica de urgencia: ante una emergencia llamá al 107 (SAME).</footer>
    </div>
  );
}
