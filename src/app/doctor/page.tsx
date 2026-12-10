import Link from 'next/link';
import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle, fmtTime } from '@/components/Shell';
import { toUtc, localParts } from '@/modules/agenda/slots';
import { setAppointmentStatus } from '@/modules/agenda/actions';
import { startEncounter } from '@/modules/clinical/actions';

export default async function Dashboard() {
  const { doctor } = await currentDoctor();
  const lp = localParts(new Date());
  const start = toUtc(lp.y, lp.m, lp.d, 0), end = toUtc(lp.y, lp.m, lp.d + 1, 0);
  const [today, upcoming, pendingDrafts, patients, recent] = await Promise.all([
    db.appointment.findMany({ where: { doctorId: doctor.id, startsAt: { gte: start, lt: end }, status: { notIn: ['CANCELLED_BY_DOCTOR', 'CANCELLED_BY_PATIENT'] } }, orderBy: { startsAt: 'asc' }, include: { patient: { include: { user: true } } } }),
    db.appointment.count({ where: { doctorId: doctor.id, startsAt: { gte: end }, status: { in: ['SCHEDULED', 'CONFIRMED'] } } }),
    db.encounter.count({ where: { doctorId: doctor.id, status: 'DRAFT' } }),
    db.patientAccessGrant.count({ where: { doctorId: doctor.id, revokedAt: null } }),
    db.encounter.findMany({ where: { doctorId: doctor.id }, orderBy: { startedAt: 'desc' }, take: 5, include: { patient: { include: { user: true } } } }),
  ]);
  return (<><PageTitle title="Inicio" sub="Tu día de un vistazo." />
    {!doctor.user.emailVerified && <Link href="/cuenta/seguridad" className="mb-4 block rounded-xl2 border border-red-200 bg-red-50 p-4 text-sm text-red-800"><b>Tu perfil NO es visible para los pacientes</b> hasta que confirmes tu email. Revisá tu bandeja o reenviá el enlace desde Seguridad. →</Link>}
    {doctor.verification !== 'VERIFIED' && <Link href="/doctor/perfil" className="mb-4 block rounded-xl2 bg-amber-50 p-4 text-sm text-amber-800">Tu perfil aún no está verificado ({doctor.verification === 'PENDING' ? 'en revisión' : 'subí tu documentación para obtener la insignia'}). →</Link>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {([['Turnos de hoy', today.length], ['Próximos turnos', upcoming], ['Consultas en borrador', pendingDrafts], ['Pacientes', patients]] as const).map(([l, v]) => <div key={l} className="card"><p className="label">{l}</p><p className="text-3xl font-bold text-brand-900">{v}</p></div>)}</div>
    <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_320px]">
      <section><h2 className="mb-2 font-bold text-brand-900">Pacientes de hoy</h2>
        <div className="space-y-2">{today.map((a) => <div key={a.id} className="card flex flex-wrap items-center justify-between gap-2"><div><b>{fmtTime(a.startsAt)} · {a.patient.user.firstName} {a.patient.user.lastName}</b>
          <p className="text-xs text-slate-500">{a.type === 'VIRTUAL' ? 'Videoconsulta' : 'Presencial'}{a.reason ? ` · ${a.reason}` : ''} · {a.status}</p></div>
          <div className="flex gap-2">{a.type === 'VIRTUAL' ? <Link className="btn-accent" href={`/doctor/videoconsulta/${a.id}`}>Entrar a la sala</Link> : <form action={startEncounter}><input type="hidden" name="patientId" value={a.patientId} /><input type="hidden" name="appointmentId" value={a.id} /><button className="btn-primary">Iniciar consulta</button></form>}
            {a.status === 'SCHEDULED' && <form action={setAppointmentStatus}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="CONFIRMED" /><button className="btn-ghost">Confirmar</button></form>}</div></div>)}
          {today.length === 0 && <p className="text-sm text-slate-500">Sin turnos para hoy.</p>}</div>
        <h2 className="mb-2 mt-6 font-bold text-brand-900">Historias clínicas recientes</h2>
        <div className="space-y-2">{recent.map((e) => <Link key={e.id} href={`/doctor/pacientes/${e.patientId}`} className="card flex justify-between hover:border-brand-500"><span>{e.patient.user.firstName} {e.patient.user.lastName}</span><span className="badge bg-slate-100 text-slate-600">{e.status === 'SIGNED' ? 'Firmada' : 'Borrador'}</span></Link>)}
          {recent.length === 0 && <p className="text-sm text-slate-500">Aún no registraste consultas.</p>}</div></section>
      <aside className="card h-fit border-brand-500/40 bg-gradient-to-br from-brand-50 to-white"><p className="badge bg-brand-900 text-white">HI DOC! AI</p>
        <h3 className="mt-2 font-bold text-brand-900">Copiloto clínico</h3>
        <p className="mt-1 text-sm text-slate-600">Transcripción, historia clínica automática y apoyo a la decisión, sólo cuando vos lo activás y con consentimiento del paciente.</p>
        <p className="mt-3 rounded-xl bg-amber-50 p-2 text-xs text-amber-800">Usás el motor de reglas por defecto. Para IA generativa y transcripción, conectá tu propia cuenta en <Link href="/doctor/ia" className="font-semibold underline">IA y audio</Link>.</p></aside></div></>);
}
