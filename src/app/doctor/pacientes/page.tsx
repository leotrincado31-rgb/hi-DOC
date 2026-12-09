import Link from 'next/link';
import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
export default async function Pacientes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { doctor } = await currentDoctor(); const { q } = await searchParams;
  const grants = await db.patientAccessGrant.findMany({ where: { doctorId: doctor.id, revokedAt: null, ...(q ? { patient: { user: { OR: [{ lastName: { contains: q, mode: 'insensitive' } }, { firstName: { contains: q, mode: 'insensitive' } }] } } } : {}) },
    include: { patient: { include: { user: true } } }, orderBy: { grantedAt: 'desc' } });
  return (<><PageTitle title="Pacientes" sub="Sólo ves pacientes que te autorizaron." />
    <form className="mb-4"><input name="q" defaultValue={q} placeholder="Buscar por nombre o apellido" className="input max-w-sm" /></form>
    <div className="space-y-2">{grants.map((g) => <Link key={g.patientId} href={`/doctor/pacientes/${g.patientId}`} className="card flex justify-between hover:border-brand-500"><b>{g.patient.user.lastName}, {g.patient.user.firstName}</b><span className="text-sm text-slate-500">{g.patient.user.email}</span></Link>)}
      {grants.length === 0 && <p className="text-sm text-slate-500">Sin pacientes todavía. Aparecerán cuando reserven un turno con vos.</p>}</div></>);
}
