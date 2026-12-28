import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { Logo } from '@/components/Logo';
import { FeedbackForm } from './FeedbackForm';
export const metadata = { title: 'Enviar sugerencia' };
export default async function Sugerencias({ searchParams }: { searchParams: Promise<{ desde?: string }> }) {
  const s = await getSession(); if (!s) redirect('/login');
  const { desde } = await searchParams; const back = s.role === 'PATIENT' ? '/paciente' : s.role === 'SECRETARY' ? '/secretaria' : s.role === 'ADMIN' || s.role === 'SUPPORT' ? '/admin' : '/doctor';
  return (<main className="mx-auto max-w-lg p-4"><div className="py-2"><Logo /></div>
    <div className="card mt-4"><h1 className="text-xl font-bold text-brand-900">Enviar sugerencia</h1>
      <p className="mb-4 mt-1 text-sm text-slate-600">Contanos qué falló, qué te falta o qué mejorarías. <b>No incluyas datos de pacientes</b> (nombres, DNI, diagnósticos).</p>
      <FeedbackForm page={desde ?? ''} /></div>
    <p className="mt-4 text-center text-sm"><Link href={desde && desde.startsWith('/') ? desde : back} className="text-brand-600">← Volver</Link></p></main>);
}
