import { notFound } from 'next/navigation';
import { currentDoctor, canAccessPatient } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { startEncounter } from '@/modules/clinical/actions';
export default async function Consulta({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ turno?: string }> }) {
  const { doctor } = await currentDoctor(); const { id } = await params; const { turno } = await searchParams;
  if (!(await canAccessPatient(doctor.id, id))) notFound();
  return (<><PageTitle title="Nueva consulta" sub="Se crea como borrador y podés firmarla cuando termines." />
    <form action={startEncounter} className="card max-w-md"><input type="hidden" name="patientId" value={id} /><input type="hidden" name="appointmentId" value={turno ?? ''} />
      <p className="mb-4 text-sm text-slate-600">Vas a abrir el editor de la consulta. Si tu plan incluye HI DOC! AI, podrás activarlo desde allí.</p><button className="btn-primary w-full">Comenzar consulta</button></form></>);
}
