import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle } from '@/components/Shell';
import { CallRoom } from '@/components/call/CallRoom';
import { inWindow } from '@/modules/telemed/access';
export const metadata = { title: 'Videoconsulta' };
export default async function Sala({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireRole('PATIENT'); const { id } = await params;
  const a = await db.appointment.findUnique({ where: { id }, include: { patient: true, doctor: { include: { user: true } } } });
  if (!a || a.patient.userId !== s.uid || a.type !== 'VIRTUAL') notFound();
  const name = `Dr/a. ${a.doctor.user.firstName} ${a.doctor.user.lastName}`;
  if (!inWindow(a) && !a.callStartedAt) return (<><PageTitle title="Videoconsulta" /><p className="card text-sm">Podés ingresar a la sala de espera 15 minutos antes de tu turno ({a.startsAt.toLocaleString('es-AR')}).</p></>);
  if (['CANCELLED_BY_DOCTOR', 'CANCELLED_BY_PATIENT'].includes(a.status)) notFound();
  return (<><PageTitle title={`Videoconsulta con ${name}`} /><CallRoom appointmentId={id} role="PATIENT" peerName={name} reviewHref={`/paciente/opinar/${a.id}`} /></>);
}
