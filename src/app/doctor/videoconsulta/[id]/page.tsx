import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { CallRoom } from '@/components/call/CallRoom';
import { inWindow } from '@/modules/telemed/access';
export const metadata = { title: 'Videoconsulta' };
export default async function Sala({ params }: { params: Promise<{ id: string }> }) {
  const { doctor } = await currentDoctor(); const { id } = await params;
  const a = await db.appointment.findUnique({ where: { id }, include: { patient: { include: { user: true } } } });
  if (!a || a.doctorId !== doctor.id || a.type !== 'VIRTUAL') notFound();
  const name = `${a.patient.user.firstName} ${a.patient.user.lastName}`;
  if (!inWindow(a) && !a.callStartedAt) return (<><PageTitle title="Videoconsulta" /><p className="card text-sm">La sala se habilita 15 minutos antes del turno ({a.startsAt.toLocaleString('es-AR')}).</p></>);
  return (<><PageTitle title={`Videoconsulta con ${name}`} sub="Conexión directa y privada. No se graba." />
    <CallRoom appointmentId={id} role="DOCTOR" peerName={name} hcHref={`/doctor/pacientes/${a.patientId}/consulta?turno=${a.id}`} /></>);
}
