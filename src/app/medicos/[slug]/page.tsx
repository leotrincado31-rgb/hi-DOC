import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';
import { getAvailableSlots, localParts } from '@/modules/agenda/slots';
import { Logo } from '@/components/Logo';
import { money } from '@/components/Shell';
import { BookingPanel } from './BookingPanel';
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const d = await db.doctor.findUnique({ where: { slug: (await params).slug }, include: { user: true } });
  return { title: d ? `Dr/a. ${d.user.firstName} ${d.user.lastName}` : 'Médico' };
}
export default async function DoctorProfile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await db.doctor.findUnique({ where: { slug }, include: { user: true, specialties: { include: { specialty: true } }, locations: true, educations: true, institutions: true,
    insurances: { include: { insurance: true } }, reviews: { where: { status: 'PUBLISHED' }, include: { reply: true }, orderBy: { createdAt: 'desc' }, take: 20 } } });
  if (!d || !d.user.active || !d.user.emailVerified) notFound(); // perfil no publicado hasta confirmar el email
  const s = await getSession();
  const slots = (await getAvailableSlots(d.id, 14)).slice(0, 80).map((x) => ({ iso: x.startsAt.toISOString(), type: x.type, day: Math.floor((x.startsAt.getTime() - 3 * 3600_000) / 86_400_000), wd: localParts(x.startsAt).wd }));
  const n = d.reviews.length;
  const avg = (k: 'qualityOfCare' | 'waitTime' | 'punctuality' | 'treatment' | 'facilities' | 'timeDedicated' | 'feeTransparency') => n ? (d.reviews.reduce((a, r) => a + r[k], 0) / n).toFixed(1) : '—';
  const extras = d.reviews.filter((r) => r.extraCharged);
  return (
    <main className="mx-auto max-w-5xl p-4"><div className="py-2"><Logo /></div>
      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <section className="card">
            <h1 className="text-2xl font-bold text-brand-900">Dr/a. {d.user.firstName} {d.user.lastName}
              {d.verification === 'VERIFIED' && <span className="badge ml-2 bg-teal-500/10 align-middle text-teal-600">✓ Perfil verificado</span>}</h1>
            <p className="text-slate-600">{d.specialties.map((x) => x.specialty.name).join(' · ')}</p>
            <p className="mt-1 text-xs text-slate-500">Matrícula {d.licenseNumber} ({d.licenseJurisdiction})</p>
            {d.bio && <p className="mt-4 text-sm text-slate-700">{d.bio}</p>}
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="label">Honorarios</dt><dd>{money(d.consultationFee, d.currency)}</dd></div>
              <div><dt className="label">Modalidad</dt><dd>{d.modality === 'BOTH' ? 'Presencial y virtual' : d.modality === 'VIRTUAL' ? 'Virtual' : 'Presencial'}</dd></div>
              <div><dt className="label">Ubicación</dt><dd>{d.locations.map((l) => `${l.address}, ${l.city}`).join(' · ') || '—'}</dd></div>
              <div><dt className="label">Coberturas</dt><dd>{d.insurances.map((i) => i.insurance.name).join(', ') || 'Consultar'}</dd></div></dl>
          </section>
          {d.educations.length > 0 && <section className="card"><h2 className="mb-2 font-bold text-brand-900">Formación</h2><ul className="space-y-1 text-sm text-slate-700">
            {d.educations.map((e) => <li key={e.id}><b>{e.title}</b> — {e.institution} {e.year}</li>)}</ul></section>}
          <section className="card"><h2 className="mb-1 font-bold text-brand-900">Opiniones verificadas</h2>
            <p className="mb-3 text-xs text-slate-500">Sólo pacientes con una consulta real pueden opinar. Las opiniones son anónimas.</p>
            {n === 0 ? <p className="text-sm text-slate-500">Todavía no hay opiniones.</p> : <>
              <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">{([['Atención', 'qualityOfCare'], ['Espera', 'waitTime'], ['Puntualidad', 'punctuality'], ['Trato', 'treatment'], ['Instalaciones', 'facilities'], ['Tiempo dedicado', 'timeDedicated'], ['Transparencia', 'feeTransparency']] as const).map(([l, k]) =>
                <div key={k} className="rounded-xl bg-mist p-2"><div className="text-xs text-slate-500">{l}</div><b>★ {avg(k)}</b></div>)}</div>
              <p className="mt-3 text-xs text-slate-500">{extras.length} de {n} reportaron cobros adicionales; {extras.filter((r) => r.extraWasInformed).length} fueron informados previamente.</p>
              <ul className="mt-3 space-y-3">{d.reviews.filter((r) => r.comment).map((r) => <li key={r.id} className="border-t pt-3 text-sm"><p>“{r.comment}”</p>
                {r.reply && <p className="mt-1 rounded-lg bg-brand-50 p-2 text-xs"><b>Respuesta del profesional:</b> {r.reply.body}</p>}</li>)}</ul></>}
          </section>
        </div>
        <BookingPanel doctorId={d.id} slots={slots} logged={s?.role === 'PATIENT'} anon={!s} />
      </div>
      <p className="mt-6 text-center text-xs text-slate-400"><Link href="/medicos">← Volver al buscador</Link></p>
    </main>
  );
}
