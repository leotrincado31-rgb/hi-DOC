import { notFound } from 'next/navigation';
import { currentDoctor, canAccessPatient } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { ConsultForm } from './ConsultForm';
export default async function Consulta({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ turno?: string }> }) {
  const { doctor } = await currentDoctor(); const { id } = await params; const { turno } = await searchParams;
  if (!(await canAccessPatient(doctor.id, id))) notFound();
  return (<><PageTitle title="Nueva consulta" sub="Podés guardar como borrador y firmar cuando termines. Las notas se almacenan cifradas." /><ConsultForm patientId={id} appointmentId={turno} /></>);
}
