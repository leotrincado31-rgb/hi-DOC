import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle } from '@/components/Shell';
import { reviewDoctor } from '@/modules/admin/actions';
export default async function Admin() {
  await requireRole('ADMIN');
  const [pending, users, doctors, appts] = await Promise.all([
    db.doctor.findMany({ where: { verification: 'PENDING' }, include: { user: true, credentials: true } }),
    db.user.count(), db.doctor.count(), db.appointment.count()]);
  return (<><PageTitle title="Verificación de profesionales" sub="El admin ve credenciales profesionales, nunca contenido clínico." />
    <div className="mb-6 grid gap-4 sm:grid-cols-3">{([['Usuarios', users], ['Médicos', doctors], ['Turnos', appts]] as const).map(([l, v]) => <div key={l} className="card"><p className="label">{l}</p><p className="text-3xl font-bold text-brand-900">{v}</p></div>)}</div>
    <div className="space-y-3">{pending.map((d) => <div key={d.id} className="card"><b>Dr/a. {d.user.firstName} {d.user.lastName}</b><p className="text-sm text-slate-500">Matrícula {d.licenseNumber} · {d.licenseJurisdiction}</p>
      <ul className="my-2 text-sm">{d.credentials.map((c) => <li key={c.id}><a className="text-brand-600 underline" target="_blank" href={`/api/credentials/${c.id}`}>{c.label}</a></li>)}{d.credentials.length === 0 && <li className="text-amber-700">Sin documentación adjunta</li>}</ul>
      <form action={reviewDoctor} className="flex gap-2"><input type="hidden" name="id" value={d.id} /><button name="decision" value="approve" className="btn-primary">Verificar</button><button name="decision" value="reject" className="btn-ghost text-red-600">Rechazar</button></form></div>)}
      {pending.length === 0 && <p className="text-sm text-slate-500">No hay verificaciones pendientes.</p>}</div></>);
}
