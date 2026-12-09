import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle } from '@/components/Shell';
import { ReviewForm } from './ReviewForm';
export default async function Opinar({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireRole('PATIENT'); const { id } = await params;
  const a = await db.appointment.findUnique({ where: { id }, include: { patient: true, doctor: { include: { user: true } }, review: true } });
  if (!a || a.patient.userId !== s.uid || a.status !== 'COMPLETED') notFound();
  return (<><PageTitle title={`Tu opinión sobre Dr/a. ${a.doctor.user.lastName}`} sub="Es anónima: el profesional nunca ve quién la escribió. Verificamos que la consulta haya ocurrido." />
    {a.review ? <p className="card text-sm">Ya enviaste tu opinión. ¡Gracias!</p> : <ReviewForm appointmentId={a.id} />}</>);
}
