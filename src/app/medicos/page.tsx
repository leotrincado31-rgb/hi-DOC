import Link from 'next/link';
import { db } from '@/lib/db';
import { searchDoctors } from '@/modules/doctors/search';
import { PublicHeader } from '@/components/PublicHeader';
import { Icon } from '@/components/Icon';
import { money } from '@/components/Shell';
import { DoctorMap } from './DoctorMap';
import { NearMe } from './NearMe';
export const metadata = { title: 'Buscar médicos' };
export const dynamic = 'force-dynamic';

type SP = Record<string, string | undefined>;
export default async function Medicos({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const num = (v?: string) => (v && !Number.isNaN(Number(v)) ? Number(v) : undefined);
  const [specialties, insurers, rows] = await Promise.all([
    db.specialty.findMany({ orderBy: { name: 'asc' } }), db.insuranceProvider.findMany({ orderBy: { name: 'asc' } }),
    searchDoctors({ specialty: sp.especialidad || undefined, city: sp.ciudad || undefined, modality: sp.modalidad as 'VIRTUAL' | 'IN_PERSON' | undefined,
      verified: sp.verificados === '1', maxFee: num(sp.maxHonorarios), insurance: sp.os || undefined, q: sp.q || undefined, lat: num(sp.lat), lng: num(sp.lng), radiusKm: num(sp.km) }),
  ]);
  const pins = rows.filter((r) => r.loc).map((r) => ({ slug: r.slug, name: `Dr/a. ${r.user.firstName} ${r.user.lastName}`, lat: r.loc!.lat, lng: r.loc!.lng }));
  return (
    <><PublicHeader />
    <main className="mx-auto max-w-6xl px-4 pb-10 pt-8">
      <h1 className="text-[27px] font-bold tracking-[-0.03em]">Encontrá tu profesional</h1><p className="mt-1 text-sm text-slate-500">Filtrá por especialidad, cobertura, modalidad y cercanía.</p>
      <form className="card mt-5 grid gap-3 md:grid-cols-4">
        <input name="q" defaultValue={sp.q} placeholder="Nombre o apellido" className="input" />
        <select name="especialidad" defaultValue={sp.especialidad ?? ''} className="input"><option value="">Todas las especialidades</option>{specialties.map((s) => <option key={s.id} value={s.slug}>{s.name}</option>)}</select>
        <input name="ciudad" defaultValue={sp.ciudad} placeholder="Ciudad" className="input" />
        <select name="os" defaultValue={sp.os ?? ''} className="input"><option value="">Cualquier cobertura</option>{insurers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
        <select name="modalidad" defaultValue={sp.modalidad ?? ''} className="input"><option value="">Presencial o virtual</option><option value="IN_PERSON">Presencial</option><option value="VIRTUAL">Telemedicina</option></select>
        <input name="maxHonorarios" type="number" min="0" defaultValue={sp.maxHonorarios} placeholder="Honorarios máx. ($)" className="input" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="verificados" value="1" defaultChecked={sp.verificados === '1'} /> Sólo verificados</label>
        <div className="flex gap-2"><button className="btn-primary flex-1">Buscar</button><NearMe lat={sp.lat} lng={sp.lng} km={sp.km} /></div>
      </form>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_420px]">
        <section aria-label="Resultados" className="space-y-3">
          <p className="text-sm text-slate-500">{rows.length} profesional{rows.length === 1 ? '' : 'es'}</p>
          {rows.map((r) => (
            <Link key={r.id} href={`/medicos/${r.slug}`} className="card block transition hover:border-teal-600 hover:shadow-pop">
              <div className="flex items-start justify-between gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-teal-500 to-[#0A9FE0] text-sm font-bold text-[#06182E]">{r.user.firstName[0]}{r.user.lastName[0]}</span>
                <div className="min-w-0 flex-1"><h2 className="font-bold tracking-[-0.01em] text-ink">Dr/a. {r.user.firstName} {r.user.lastName}
                  {r.verification === 'VERIFIED' && <span className="badge ml-2 bg-teal-500/10 text-teal-700" title="Matrícula y títulos verificados"><Icon name="shield" size={12} />Verificado</span>}</h2>
                  <p className="text-sm text-slate-600">{r.specialties.map((s) => s.specialty.name).join(', ')}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><Icon name="pin" size={12} />{r.loc ? `${r.loc.address}, ${r.loc.city}` : 'Sin ubicación'}{r.distanceKm != null && ` · a ${r.distanceKm.toFixed(1)} km`}</p></div>
                <div className="text-right text-sm"><p className="num font-semibold">{money(r.consultationFee, r.currency)}</p>
                  <p className="text-xs text-slate-500">{r.modality === 'BOTH' ? 'Presencial y virtual' : r.modality === 'VIRTUAL' ? 'Virtual' : 'Presencial'}</p>
                  {r.ratingAvg && <p className="num text-xs font-semibold text-amber-600">★ {r.ratingAvg.toFixed(1)} <span className="font-normal text-slate-400">({r.ratingCount})</span></p>}</div></div>
            </Link>))}
          {rows.length === 0 && <div className="card text-center text-slate-500">No encontramos profesionales con esos filtros.</div>}
        </section>
        <div className="h-[420px] overflow-hidden rounded-xl2 border border-slate-200 lg:sticky lg:top-4 lg:h-[560px]"><DoctorMap pins={pins} /></div>
      </div>
    </main></>
  );
}
