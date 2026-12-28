import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { ALL_DOCS, LEGAL_VERSION } from '@/modules/legal/documents';
export const dynamic = 'force-dynamic'; // los datos del responsable se leen al atender
export default async function Legal({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const d = ALL_DOCS.find((x) => x.slug === slug); if (!d) notFound();
  return (<main className="mx-auto max-w-2xl p-4"><div className="py-2"><Logo /></div>
    <p role="note" className="my-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900"><b>Borrador pendiente de revisión legal.</b> Este texto fue redactado sin intervención de un abogado y debe ser revisado y aprobado antes del lanzamiento. Los datos entre [corchetes] están por completar.</p>
    <article className="card"><h1 className="text-2xl font-bold text-brand-900">{d.title}</h1><p className="text-xs text-slate-500">Versión {LEGAL_VERSION}</p>
      {d.intro && <p className="mt-3 text-sm">{d.intro}</p>}
      {d.sections.map(([h, t]) => <section key={h} className="mt-4"><h2 className="font-bold text-brand-900">{h}</h2><p className="mt-1 text-sm leading-relaxed text-slate-700">{t}</p></section>)}</article>
    <nav className="mt-4 flex flex-wrap gap-3 text-sm">{ALL_DOCS.map((x) => <Link key={x.slug} href={`/legal/${x.slug}`} className="text-brand-600 underline">{x.title}</Link>)}</nav></main>);
}
