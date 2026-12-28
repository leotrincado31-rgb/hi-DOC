import Link from 'next/link';
import { db } from '@/lib/db';
import type { Staff } from '@/modules/staff/access';
import { PageTitle } from '@/components/Shell';
import { patientEmail } from '@/modules/patients/contact';
export async function PatientsView({ staff, q }: { staff: Staff; q?: string }) {
  const { doctor, base, isDoctor } = staff;
  const grants = await db.patientAccessGrant.findMany({ where: { doctorId: doctor.id, revokedAt: null, ...(q ? { patient: { user: { OR: [{ lastName: { contains: q, mode: 'insensitive' } }, { firstName: { contains: q, mode: 'insensitive' } }, { patient: { documentNumber: { contains: q.replace(/[\s.-]/g, '') || q } } }] } } } : {}) },
    include: { patient: { include: { user: true } } }, orderBy: { grantedAt: 'desc' } });
  return (<><PageTitle title="Pacientes" sub="Sólo ves pacientes que te autorizaron." />
    <div className="mb-4 flex flex-wrap items-center gap-2"><form className="flex-1"><input name="q" defaultValue={q} placeholder="Buscar por nombre, apellido o documento" className="input max-w-sm" /></form>{isDoctor && <Link href="/doctor/pacientes/importar" className="btn-ghost">Importar planilla</Link>}<Link href={`${base}/pacientes/nuevo`} className="btn-primary">+ Nuevo paciente</Link></div>
    <div className="space-y-2">{isDoctor ? grants.map((g) => <Link key={g.patientId} href={`/doctor/pacientes/${g.patientId}`} className="card flex justify-between hover:border-brand-500"><b>{g.patient.user.lastName}, {g.patient.user.firstName}</b><span className="text-sm text-slate-500">{patientEmail(g.patient) ?? g.patient.user.phone ?? 'Sin contacto cargado'}</span></Link>)
      // La secretaría no entra a la historia clínica: sólo contacto y turnos
      : grants.map((g) => <div key={g.patientId} className="card flex flex-wrap items-center justify-between gap-2"><div><b>{g.patient.user.lastName}, {g.patient.user.firstName}</b><p className="text-sm text-slate-500">{[g.patient.documentNumber, g.patient.user.phone, patientEmail(g.patient)].filter(Boolean).join(' · ') || 'Sin contacto cargado'}</p></div>
        <div className="flex gap-2"><Link href={`${base}/agenda/nuevo?paciente=${g.patientId}`} className="btn-ghost">Dar turno</Link>{g.patient.createdByDoctorId === doctor.id && <Link href={`${base}/pacientes/${g.patientId}/datos`} className="btn-ghost">Editar datos</Link>}</div></div>)}
      {grants.length === 0 && <p className="text-sm text-slate-500">{q ? 'No hay pacientes que coincidan.' : 'Sin pacientes todavía. Cargalos con «Nuevo paciente» o esperá a que reserven un turno.'}</p>}</div></>);
}
