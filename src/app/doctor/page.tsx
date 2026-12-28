import Link from 'next/link';
import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { Kpi, Panel, fmtTime } from '@/components/Shell';
import { Icon } from '@/components/Icon';
import { toUtc, localParts } from '@/modules/agenda/slots';
import { setAppointmentStatus } from '@/modules/agenda/actions';
import { startEncounter } from '@/modules/clinical/actions';

const ST: Record<string, [string, string]> = {
  SCHEDULED: ['Pendiente', 'bg-slate-100 text-slate-600'], CONFIRMED: ['Confirmado', 'bg-brand-50 text-brand-600'],
  IN_PROGRESS: ['En consulta', 'bg-brand-900 text-white'], COMPLETED: ['Atendido', 'bg-teal-500/10 text-teal-700'], NO_SHOW: ['Ausente', 'bg-red-50 text-red-700'],
};
const sparkPath = (v: number[]) => { const max = Math.max(...v, 1); return v.map((n, i) => `${i ? 'L' : 'M'}${(i / (v.length - 1)) * 120} ${30 - (n / max) * 26}`).join(' '); };

export default async function Dashboard() {
  const { doctor, session } = await currentDoctor();
  const now = new Date(); const lp = localParts(now);
  const start = toUtc(lp.y, lp.m, lp.d, 0), end = toUtc(lp.y, lp.m, lp.d + 1, 0);
  const week = 7 * 86_400_000, weeks8 = new Date(now.getTime() - 8 * week);
  const [today, upcoming, drafts, patients, recent, invoices, reviewsNew, enc8] = await Promise.all([
    db.appointment.findMany({ where: { doctorId: doctor.id, startsAt: { gte: start, lt: end }, status: { notIn: ['CANCELLED_BY_DOCTOR', 'CANCELLED_BY_PATIENT'] } }, orderBy: { startsAt: 'asc' }, include: { patient: { include: { user: true } } } }),
    db.appointment.count({ where: { doctorId: doctor.id, startsAt: { gte: end, lt: new Date(end.getTime() + 6 * 86_400_000) }, status: { in: ['SCHEDULED', 'CONFIRMED'] } } }),
    db.encounter.count({ where: { doctorId: doctor.id, status: 'DRAFT' } }),
    db.patientAccessGrant.count({ where: { doctorId: doctor.id, revokedAt: null } }),
    db.encounter.findMany({ where: { doctorId: doctor.id }, orderBy: { startedAt: 'desc' }, take: 5, include: { patient: { include: { user: true } } } }),
    db.appointment.count({ where: { doctorId: doctor.id, invoiceStatus: 'REQUESTED' } }),
    db.review.count({ where: { doctorId: doctor.id, status: 'PUBLISHED', reply: null } }),
    db.encounter.findMany({ where: { doctorId: doctor.id, startedAt: { gte: weeks8 } }, select: { startedAt: true } }),
  ]);
  // Consultas por semana (últimas 8): datos reales
  const buckets = Array(8).fill(0); for (const e of enc8) { const i = 7 - Math.floor((now.getTime() - e.startedAt.getTime()) / week); if (i >= 0 && i < 8) buckets[i]++; }
  const done = today.filter((a) => a.status === 'COMPLETED').length;
  const virtual = today.filter((a) => a.type === 'VIRTUAL').length;
  const first = session.name.split(' ').slice(0, 2).join(' ');
  const date = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' }).format(now);
  const nextId = today.find((a) => !['COMPLETED', 'NO_SHOW'].includes(a.status))?.id;
  const todo: [string, number, string, 'pen' | 'doc' | 'star'][] = [['Firmar borradores de consulta', drafts, '/doctor/pacientes', 'pen'], ['Facturas por emitir', invoices, '/doctor/facturas', 'doc'], ['Opiniones para responder', reviewsNew, '/doctor/opiniones', 'star']];
  return (<>
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-[27px] font-bold leading-tight tracking-[-0.03em]">Hola, {first}</h1>
      <p className="mt-1 text-sm text-slate-500"><span className="first-letter:uppercase">{date}</span> · {today.length ? `${today.length} turno${today.length > 1 ? 's' : ''} hoy${virtual ? `, ${virtual} virtual${virtual > 1 ? 'es' : ''}` : ''}` : 'Sin turnos para hoy'}</p></div>
      <Link href="/doctor/agenda" className="btn-ghost"><Icon name="cal" size={16} />Ver agenda</Link></header>
    {!doctor.user.emailVerified && <Link href="/cuenta/seguridad" className="mb-4 flex items-center gap-3 rounded-xl2 border border-red-200 bg-red-50 p-4 text-sm text-red-800"><Icon name="shield" /><span><b>Tu perfil NO es visible para los pacientes</b> hasta que confirmes tu email. Revisá tu bandeja o reenviá el enlace desde Seguridad.</span></Link>}
    {doctor.verification !== 'VERIFIED' && <Link href="/doctor/perfil" className="mb-4 flex items-center gap-3 rounded-xl2 border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><Icon name="check" /><span>Tu perfil aún no está verificado ({doctor.verification === 'PENDING' ? 'en revisión' : 'subí tu documentación para obtener la insignia'}).</span></Link>}
    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi label="Turnos de hoy" value={today.length} icon="cal" hint={today.length ? `${done} atendido${done === 1 ? '' : 's'}` : 'Día libre'} />
      <Kpi label="Próximos 7 días" value={upcoming} icon="video" hint="Turnos por atender" />
      <Kpi label="Borradores sin firmar" value={drafts} icon="pen" tone="amber" hint={drafts ? 'Revisalos y firmalos' : 'Todo al día'} />
      <Kpi label="Pacientes con acceso" value={patients} icon="users" tone="teal" hint="Te autorizaron su HC" /></div>
    <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_330px]">
      <Panel title="Agenda de hoy" sub="Hora de Buenos Aires">
        {today.length === 0 && <p className="px-5 py-8 text-center text-sm text-slate-500">No tenés turnos para hoy.</p>}
        {today.map((a) => { const [lbl, cls] = ST[a.status] ?? ['—', 'bg-slate-100']; const cur = a.id === nextId;
          return <div key={a.id} className={`relative flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-100 px-5 py-3.5 last:border-0 ${cur ? 'bg-teal-500/[.06]' : ''}`}>
            {cur && <span className="absolute inset-y-0 left-0 w-[3px] bg-teal-500" />}
            <span className="num w-[52px] font-mono text-[13px] font-semibold text-slate-600">{fmtTime(a.startsAt)}</span>
            <span className={`h-2.5 w-2.5 rounded-full border-2 ${a.status === 'COMPLETED' ? 'border-teal-600 bg-teal-600' : cur ? 'border-teal-500 bg-teal-500 ring-4 ring-teal-500/20' : 'border-slate-300 bg-white'}`} />
            <div className="min-w-[160px] flex-1"><p className="font-semibold">{a.patient.user.firstName} {a.patient.user.lastName}{a.type === 'VIRTUAL' && <span className="ml-2 inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-[11.5px] font-semibold text-brand-500"><Icon name="video" size={12} />Virtual</span>}</p>
              <p className="text-[12.5px] text-slate-500">{a.reason || (a.type === 'VIRTUAL' ? 'Videoconsulta' : 'Presencial')}</p></div>
            <span className={`badge ${cls}`}>{lbl}</span>
            <div className="flex gap-2">{a.type === 'VIRTUAL' ? <Link className="btn-accent !px-3 !py-1.5" href={`/doctor/videoconsulta/${a.id}`}>Entrar a la sala</Link>
              : <form action={startEncounter}><input type="hidden" name="patientId" value={a.patientId} /><input type="hidden" name="appointmentId" value={a.id} /><button className="btn-primary !px-3 !py-1.5">Iniciar consulta</button></form>}
              {a.status === 'SCHEDULED' && <form action={setAppointmentStatus}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="CONFIRMED" /><button className="btn-ghost !px-3 !py-1.5">Confirmar</button></form>}</div></div>; })}
      </Panel>
      <aside className="space-y-4">
        <div className="relative overflow-hidden rounded-xl2 border border-[#14335A] bg-[radial-gradient(120%_90%_at_100%_0%,#0F3A63_0%,#0A1930_55%)] p-5 text-white">
          <span className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[radial-gradient(circle,rgba(25,211,181,.35),transparent_70%)]" />
          <span className="relative inline-flex items-center gap-1.5 rounded-full bg-teal-500/[.12] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-teal-500"><Icon name="spark" size={13} />HI DOC! AI</span>
          <h3 className="relative mt-3 text-[19px] font-bold tracking-[-0.03em]">Tu copiloto de consulta</h3>
          <p className="relative mt-1.5 text-[12.5px] leading-relaxed text-[#AFC0DB]">Transcribe, arma el borrador de la historia clínica y sugiere con referencias reales. Se activa sólo cuando vos querés y con consentimiento del paciente.</p>
          <Link href="/doctor/ia" className="btn-accent relative mt-4 !px-3.5 !py-2 text-[12.5px]">Configurar mi IA <Icon name="arrow" size={14} /></Link></div>
        <Panel title="Para resolver">{todo.map(([l, n, href, ic]) => <Link key={l} href={href} className="flex items-center gap-3 border-b border-slate-100 px-5 py-3 text-[13px] last:border-0 hover:bg-slate-50"><Icon name={ic} size={16} className="text-slate-500" />{l}
          <span className={`num ml-auto rounded-md px-2 text-[12px] font-bold ${n ? 'bg-[#FFF1E6] text-[#B4540A]' : 'bg-slate-100 text-slate-400'}`}>{n}</span></Link>)}</Panel>
        <Panel title="Consultas por semana" sub="Últimas 8 semanas"><div className="px-5 pb-4 pt-3"><svg viewBox="0 0 120 32" className="h-12 w-full" preserveAspectRatio="none" aria-label="Consultas por semana"><path d={sparkPath(buckets)} fill="none" stroke="#0B9C84" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>
          <div className="mt-1 flex justify-between text-[11px] text-slate-400"><span>Hace 8 sem.</span><span className="num font-semibold text-slate-600">{buckets[7]} esta semana</span></div></div></Panel>
      </aside></div>
    <Panel title="Historias clínicas recientes" className="mt-4" action={<Link href="/doctor/pacientes" className="text-xs font-semibold text-brand-600">Ver pacientes</Link>}>
      {recent.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">Aún no registraste consultas.</p>}
      {recent.map((e) => <Link key={e.id} href={`/doctor/pacientes/${e.patientId}`} className="flex items-center justify-between border-b border-slate-100 px-5 py-3 text-sm last:border-0 hover:bg-slate-50"><span className="font-medium">{e.patient.user.firstName} {e.patient.user.lastName}</span><span className={`badge ${e.status === 'SIGNED' ? 'bg-teal-500/10 text-teal-700' : 'bg-[#FFF1E6] text-[#B4540A]'}`}>{e.status === 'SIGNED' ? 'Firmada' : 'Borrador'}</span></Link>)}
    </Panel></>);
}
