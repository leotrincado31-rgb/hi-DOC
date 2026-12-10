import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle } from '@/components/Shell';
import { PhoneForm } from './PhoneForm';
export const metadata = { title: 'Mis datos' };
export default async function Datos() {
  const s = await requireRole('PATIENT'); const u = await db.user.findUniqueOrThrow({ where: { id: s.uid } });
  return (<><PageTitle title="Mis datos" sub="Necesitamos tu teléfono para confirmar y avisarte de tus turnos." />
    <section className="card max-w-md"><p className="mb-3 text-sm">{u.firstName} {u.lastName} · {u.email}</p><PhoneForm phone={u.phone ?? ''} /></section></>);
}
