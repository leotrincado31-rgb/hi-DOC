import Link from 'next/link';
import { Logo } from './Logo';
import { getSession } from '@/lib/session';
/** Cabecera de las páginas públicas (inicio, buscador, perfiles, precios). */
export async function PublicHeader({ dark = false }: { dark?: boolean }) {
  const s = await getSession();
  const home = s?.role === 'DOCTOR' ? '/doctor' : s?.role === 'PATIENT' ? '/paciente' : s?.role === 'SECRETARY' ? '/secretaria' : s ? '/admin' : '/login';
  const link = dark ? 'text-[#B4C0D8] hover:text-white' : 'text-slate-600 hover:text-ink';
  return (
    <header className={dark ? 'relative z-10' : 'sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur'}>
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3"><Logo light={dark} />
        <nav className="flex items-center gap-1 text-sm font-medium">
          <Link href="/medicos" className={`px-3 py-2 ${link}`}>Buscar médicos</Link><Link href="/precios" className={`px-3 py-2 ${link}`}>Precios</Link>
          <Link href={home} className={dark ? 'btn bg-white text-brand-900 hover:bg-slate-100 !py-2' : 'btn-primary !py-2'}>{s ? 'Mi panel' : 'Ingresar'}</Link></nav></div>
    </header>
  );
}
