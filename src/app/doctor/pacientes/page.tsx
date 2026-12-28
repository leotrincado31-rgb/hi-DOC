import Link from 'next/link';
import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { patientEmail } from '@/modules/patients/contact';
export default async function Pacientes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { doctor } = await currentDoctor(); const { q } = await searchParams;
  const grants = await db.patientAccessGrant.findMany({ where: { doctorId: doctor.id, revokedAt: null, ...(q ? { patient: { user: { OR: [{ lastName: { contains: q, mode: 'insensitive' } }, { firstName: { contains: q, mode: 'insensitive' } }, { patient: { documentNumber: { contains: q.replace(/[\s.-]/g, '') || q } } }] } } } : {}) },
    include: { patient: { include: { user: true } } }, orderBy: { grantedAt: 'desc' } });
  return (<><PageTitle title="Pacientes" sub="Sólo ves pacientes que te autorizaron." />
    <div className="mb-4 flex flex-wrap items-center gap-2"><form className="flex-1"><input name="q" defaultValue={q} placeholder="Buscar por nombre, apellido o documento" className="input max-w-sm" /></form><Link href="/doctor/pacientes/nuevo" className="btn-primary">+ Nuevo paciente</Link></div>
    <div className="space-y-2">{grants.map((g) => <Link key={g.patientId} href={`/doctor/pacientes/${g.patientId}`} className="card flex justify-between hover:border-brand-500"><b>{g.patient.user.lastName}, {g.patient.user.firstName}</b><span className="text-sm text-slate-500">{patientEmail(g.patient) ?? g.patient.user.phone ?? 'Sin contacto cargado'}</span></Link>)}
      {grants.length === 0 && <p className="text-sm text-slate-500">{q ? 'No hay pacientes que coincidan.' : 'Sin pacientes todavía. Cargalos con «Nuevo paciente» o esperá a que reserven un turno.'}</p>}</div></>);
}
