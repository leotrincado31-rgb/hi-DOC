import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { Kpi, Panel } from '@/components/Shell';
import { Icon } from '@/components/Icon';
import { reviewDoctor } from '@/modules/admin/actions';
export default async function Admin() {
  await requireRole('ADMIN');
  const [pending, users, doctors, appts, subs] = await Promise.all([
    db.doctor.findMany({ where: { verification: 'PENDING' }, include: { user: true, credentials: true } }),
    db.user.count(), db.doctor.count(), db.appointment.count(), db.subscription.count({ where: { plan: { code: { not: 'FREE' } }, status: 'ACTIVE' } })]);
  return (<>
    <header className="mb-6"><h1 className="text-[27px] font-bold leading-tight tracking-[-0.03em]">Panel de administración</h1><p className="mt-1 text-sm text-slate-500">El admin ve credenciales profesionales, nunca contenido clínico.</p></header>
    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi label="Usuarios" value={users} icon="users" /><Kpi label="Médicos" value={doctors} icon="heart" tone="teal" /><Kpi label="Turnos" value={appts} icon="cal" /><Kpi label="Suscripciones pagas" value={subs} icon="card" tone="amber" /></div>
    <Panel className="mt-4" title="Verificaciones pendientes" sub={`${pending.length} profesional${pending.length === 1 ? '' : 'es'} esperando revisión`}>
      {pending.length === 0 && <p className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500"><Icon name="check" className="text-teal-600" />No hay verificaciones pendientes.</p>}
      {pending.map((d) => <div key={d.id} className="border-b border-slate-100 px-5 py-4 last:border-0"><div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="font-semibold">Dr/a. {d.user.firstName} {d.user.lastName}</p><p className="text-[12.5px] text-slate-500">Matrícula <span className="font-mono">{d.licenseNumber}</span> · {d.licenseJurisdiction}</p>
          <ul className="mt-2 space-y-1 text-sm">{d.credentials.map((c) => <li key={c.id}><a className="inline-flex items-center gap-1.5 text-brand-600 underline" target="_blank" href={`/api/credentials/${c.id}`}><Icon name="doc" size={14} />{c.label}</a></li>)}{d.credentials.length === 0 && <li className="text-amber-700">Sin documentación adjunta</li>}</ul></div>
        <form action={reviewDoctor} className="flex gap-2"><input type="hidden" name="id" value={d.id} /><button name="decision" value="approve" className="btn-primary !py-2">Verificar</button><button name="decision" value="reject" className="btn-ghost !py-2 text-red-600">Rechazar</button></form></div></div>)}</Panel></>);
}
