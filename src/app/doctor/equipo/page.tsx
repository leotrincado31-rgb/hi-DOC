import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { Form, Field } from '@/components/ui';
import { ConfirmButton } from '@/components/ConfirmButton';
import { invite, revoke } from '@/modules/staff/actions';

export default async function Equipo() {
  const { doctor } = await currentDoctor();
  const list = await db.secretary.findMany({ where: { doctorId: doctor.id, revokedAt: null }, include: { user: true }, orderBy: { createdAt: 'asc' } });
  return (<><PageTitle title="Secretaría" sub="Maneja la agenda, los turnos, los cobros y los datos de contacto. No ve historias clínicas, consultas ni documentos." />
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card space-y-2"><h2 className="font-bold text-brand-900">Usuarios con acceso</h2>
        {list.map((s) => <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-mist px-3 py-2 text-sm">
          <span><b>{s.user.firstName} {s.user.lastName}</b><span className="block text-xs text-slate-500 [overflow-wrap:anywhere]">{s.user.email} · {s.acceptedAt ? `activo desde ${fmtDateTime(s.acceptedAt)}` : 'invitación pendiente'}</span></span>
          <ConfirmButton action={revoke} id={s.id} message={`¿Quitar el acceso de ${s.user.firstName}?`}>Quitar acceso</ConfirmButton></div>)}
        {!list.length && <p className="text-sm text-slate-500">Nadie más tiene acceso.</p>}</section>
      <section className="card"><h2 className="mb-3 font-bold text-brand-900">Invitar</h2>
        <Form action={invite} submit="Crear enlace de invitación" className="[&_[role=status]]:[overflow-wrap:anywhere]"><Field label="Nombre" name="firstName" required /><Field label="Apellido" name="lastName" required /><Field label="Email de la persona" name="email" type="email" required /></Form>
        <p className="mt-2 text-xs text-slate-500">Para volver a generar el enlace, completá de nuevo con el mismo email (la clave anterior deja de servir).</p></section></div></>);
}
