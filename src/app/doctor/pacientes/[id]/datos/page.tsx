import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { currentDoctor, canAccessPatient } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { PatientForm } from '@/components/PatientForm';

export default async function Datos({ params }: { params: Promise<{ id: string }> }) {
  const { doctor } = await currentDoctor(); const { id } = await params;
  const p = await db.patient.findUnique({ where: { id }, include: { user: true } });
  if (!p || p.createdByDoctorId !== doctor.id || !(await canAccessPatient(doctor.id, id))) notFound();
  return (<><PageTitle title="Datos del paciente" /><PatientForm v={{ ...p, id: p.id, firstName: p.user.firstName, lastName: p.user.lastName, phone: p.user.phone, email: p.contactEmail }} /></>);
}
