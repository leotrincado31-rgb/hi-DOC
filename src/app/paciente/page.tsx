import Link from 'next/link';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { Kpi, Panel, fmtDateTime } from '@/components/Shell';
import { Icon } from '@/components/Icon';
export default async function Inicio() {
  const s = await requireRole('PATIENT');
  const p = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  const [next, docs, mine] = await Promise.all([
    db.appointment.findMany({ where: { patientId: p.id, startsAt: { gte: new Date() }, status: { in: ['SCHEDULED', 'CONFIRMED'] } }, orderBy: { startsAt: 'asc' }, take: 5, include: { doctor: { include: { user: true } } } }),
    db.medicalDocument.count({ where: { patientId: p.id } }),
    db.patientAccessGrant.findMany({ where: { patientId: p.id, revokedAt: null }, include: { doctor: { include: { user: true, specialties: { include: { specialty: true } } } } } }),
  ]);
  const first = s.name.split(' ')[0];
  return (<>
    <header className="mb-6"><h1 className="text-[27px] font-bold leading-tight tracking-[-0.03em]">Hola, {first}</h1><p className="mt-1 text-sm text-slate-500">Tu salud, en un solo lugar.</p></header>
    <div className="grid gap-3.5 md:grid-cols-[1.4fr_1fr_1fr]">
      <Link href="/medicos" className="relative flex flex-col justify-between overflow-hidden rounded-xl2 border border-[#14335A] bg-[radial-gradient(120%_90%_at_100%_0%,#0F3A63_0%,#0A1930_55%)] p-5 text-white">
        <span className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[radial-gradient(circle,rgba(25,211,181,.35),transparent_70%)]" />
        <span className="relative inline-flex w-fit items-center gap-1.5 rounded-full bg-teal-500/[.12] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-teal-500"><Icon name="search" size={13} />Buscador</span>
        <div className="relative mt-6"><h2 className="text-xl font-bold tracking-[-0.03em]">Buscar un médico</h2><p className="mt-1 text-[13px] text-[#AFC0DB]">Por especialidad, cercanía y cobertura. Reservá en un minuto.</p></div></Link>
      <Kpi label="Próximos turnos" value={next.length} icon="cal" hint={next[0] ? `El primero: ${fmtDateTime(next[0].startsAt)}` : 'Sin turnos reservados'} />
      <Link href="/paciente/documentos" className="block"><Kpi label="Mis documentos" value={docs} icon="folder" tone="teal" hint="Estudios y certificados" /></Link></div>
    <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel title="Próximos turnos" action={<Link href="/paciente/turnos" className="text-xs font-semibold text-brand-600">Ver todos</Link>}>
        {next.length === 0 && <p className="px-5 py-8 text-center text-sm text-slate-500">No tenés turnos próximos. <Link href="/medicos" className="font-semibold text-brand-600">Buscá un profesional</Link>.</p>}
        {next.map((a) => <div key={a.id} className="flex items-center gap-4 border-b border-slate-100 px-5 py-3.5 last:border-0">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-brand-50 text-brand-500"><Icon name={a.type === 'VIRTUAL' ? 'video' : 'pin'} size={18} /></span>
          <div className="min-w-0 flex-1"><p className="font-semibold">Dr/a. {a.doctor.user.firstName} {a.doctor.user.lastName}</p><p className="text-[12.5px] text-slate-500">{fmtDateTime(a.startsAt)} · {a.type === 'VIRTUAL' ? 'Videoconsulta' : 'Presencial'}</p></div>
          {a.type === 'VIRTUAL' && <Link href={`/paciente/videoconsulta/${a.id}`} className="btn-ghost !px-3 !py-1.5 text-xs">Sala</Link>}</div>)}</Panel>
      <Panel title="Mis profesionales" sub="Con acceso a tu historia clínica">
        {mine.length === 0 && <p className="px-5 py-8 text-center text-sm text-slate-500">Aún no atendiste con ningún profesional.</p>}
        {mine.map((g) => <Link key={g.doctorId} href={`/medicos/${g.doctor.slug}`} className="flex items-center gap-3 border-b border-slate-100 px-5 py-3 last:border-0 hover:bg-slate-50">
          <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-gradient-to-br from-teal-500 to-[#0A9FE0] text-xs font-bold text-[#06182E]">{g.doctor.user.firstName[0]}{g.doctor.user.lastName[0]}</span>
          <div><p className="text-sm font-semibold">Dr/a. {g.doctor.user.firstName} {g.doctor.user.lastName}</p><p className="text-xs text-slate-500">{g.doctor.specialties.map((x) => x.specialty.name).join(', ')}</p></div></Link>)}</Panel></div></>);
}
