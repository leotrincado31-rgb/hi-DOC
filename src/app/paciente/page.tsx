import Link from 'next/link';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle, fmtDateTime } from '@/components/Shell';
export default async function Inicio() {
  const s = await requireRole('PATIENT');
  const p = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  const [next, docs, mine] = await Promise.all([
    db.appointment.findMany({ where: { patientId: p.id, startsAt: { gte: new Date() }, status: { in: ['SCHEDULED', 'CONFIRMED'] } }, orderBy: { startsAt: 'asc' }, take: 3, include: { doctor: { include: { user: true } } } }),
    db.medicalDocument.count({ where: { patientId: p.id } }),
    db.patientAccessGrant.findMany({ where: { patientId: p.id, revokedAt: null }, include: { doctor: { include: { user: true, specialties: { include: { specialty: true } } } } } }),
  ]);
  return (<><PageTitle title={`Hola, ${s.name.split(' ')[0]} 👋`} sub="Tu salud, en un solo lugar." />
    <div className="grid gap-4 md:grid-cols-3">
      <Link href="/medicos" className="card bg-gradient-to-br from-brand-900 to-brand-700 text-white"><h2 className="font-bold">Buscar un médico</h2><p className="mt-1 text-sm text-white/80">Por especialidad, cercanía y cobertura.</p></Link>
      <div className="card"><p className="label">Próximos turnos</p><p className="text-3xl font-bold text-brand-900">{next.length}</p></div>
      <Link href="/paciente/documentos" className="card"><p className="label">Documentos</p><p className="text-3xl font-bold text-brand-900">{docs}</p></Link></div>
    <h2 className="mb-2 mt-8 font-bold text-brand-900">Próximos turnos</h2>
    <div className="space-y-2">{next.map((a) => <div key={a.id} className="card flex items-center justify-between"><div><b>Dr/a. {a.doctor.user.firstName} {a.doctor.user.lastName}</b><p className="text-sm text-slate-500">{fmtDateTime(a.startsAt)} · {a.type === 'VIRTUAL' ? 'Videoconsulta' : 'Presencial'}</p></div></div>)}
      {next.length === 0 && <p className="text-sm text-slate-500">No tenés turnos próximos.</p>}</div>
    <h2 className="mb-2 mt-8 font-bold text-brand-900">Mis profesionales</h2>
    <div className="grid gap-2 sm:grid-cols-2">{mine.map((g) => <Link key={g.doctorId} href={`/medicos/${g.doctor.slug}`} className="card"><b>Dr/a. {g.doctor.user.firstName} {g.doctor.user.lastName}</b><p className="text-sm text-slate-500">{g.doctor.specialties.map((x) => x.specialty.name).join(', ')}</p></Link>)}
      {mine.length === 0 && <p className="text-sm text-slate-500">Aún no atendiste con ningún profesional.</p>}</div></>);
}
