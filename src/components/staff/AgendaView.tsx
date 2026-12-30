import { db } from '@/lib/db';
import type { Staff } from '@/modules/staff/access';
import Link from 'next/link';
import { PageTitle, fmtDateTime, fmtTime, money } from '@/components/Shell';
import { balanceOf, METHOD_LABEL, type Method } from '@/modules/collections/methods';
import { dayKey, parseLocal } from '@/modules/agenda/slots';
import { dayLabel } from '@/components/SlotForm';
import { STATUS_BADGE } from '@/app/doctor/agenda/status';
import { Form } from '@/components/ui';
import { addAvailability, removeAvailability, addTimeBlock, removeTimeBlock } from '@/modules/agenda/actions';
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export async function AgendaView({ staff, dia }: { staff: Staff; dia?: string }) {
  const { doctor, base, isDoctor } = staff;
  const today = dayKey(new Date());
  const from = parseLocal(`${dia}T00:00`) ?? parseLocal(`${today}T00:00`)!;
  const day = dayKey(from), shift = (n: number) => dayKey(new Date(from.getTime() + n * 86_400_000));
  const [rules, blocks, appts] = await Promise.all([
    db.availabilityRule.findMany({ where: { doctorId: doctor.id }, orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }] }),
    db.timeBlock.findMany({ where: { doctorId: doctor.id, endsAt: { gt: new Date() } }, orderBy: { startsAt: 'asc' } }),
    db.appointment.findMany({ where: { doctorId: doctor.id, startsAt: { gte: from, lt: new Date(from.getTime() + 86_400_000) } }, orderBy: { startsAt: 'asc' }, include: { patient: { include: { user: true } }, collections: true } }),
  ]);
  // Cobros hechos este día (aunque sean de turnos de otra fecha)
  const cash = await db.collection.groupBy({ by: ['method'], _sum: { amount: true }, where: { voidedAt: null, createdAt: { gte: from, lt: new Date(from.getTime() + 86_400_000) }, appointment: { doctorId: doctor.id } } });
  const total = cash.reduce((t, c) => t + (c._sum.amount ?? 0), 0);
  const count = (...st: string[]) => appts.filter((a) => st.includes(a.status)).length;
  const counters: [string, number][] = [['Pendientes', count('SCHEDULED', 'CONFIRMED')], ['En consulta', count('IN_PROGRESS')], ['Atendidos', count('COMPLETED')], ['Ausentes', count('NO_SHOW')], ['Cancelados', count('CANCELLED_BY_PATIENT', 'CANCELLED_BY_DOCTOR')]];
  return (<><PageTitle title="Agenda" sub={`Turnos de ${doctor.slotMinutes} minutos. Los pacientes reservan sólo en tus horarios libres, sin superposiciones.`} />
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <Link href={`?dia=${shift(-1)}`} className="btn-ghost" aria-label="Día anterior">←</Link>
      <form className="flex gap-2"><input type="date" name="dia" defaultValue={day} key={day} className="input" aria-label="Día" /><button className="btn-ghost">Ver</button></form>
      <Link href={`?dia=${shift(1)}`} className="btn-ghost" aria-label="Día siguiente">→</Link>
      {day !== today && <Link href={`${base}/agenda`} className="btn-ghost">Hoy</Link>}
      <Link href={`${base}/agenda/recordatorios`} className="btn-ghost ml-auto">Recordatorios</Link>
      <Link href={`${base}/agenda/nuevo?dia=${day}`} className="btn-primary">+ Dar turno</Link></div>
    <h2 className="mb-2 font-bold text-brand-900 first-letter:uppercase">{dayLabel(day)}</h2>
    <p className="mb-3 flex flex-wrap gap-2 text-xs">{counters.map(([l, n]) => <span key={l} className="badge bg-slate-100 text-slate-600">{l}: <b>{n}</b></span>)}</p>
    {total > 0 && <p className="mb-3 text-sm">Cobrado este día: <b className="num">{money(total, doctor.currency)}</b> <span className="text-slate-500">({cash.map((c) => `${METHOD_LABEL[c.method as Method].toLowerCase()} ${money(c._sum.amount, doctor.currency)}`).join(' · ')})</span></p>}
    <div className="mb-8 space-y-2">{appts.map((a) => { const [label, cls] = STATUS_BADGE[a.status]; return <Link key={a.id} href={`${base}/agenda/turno/${a.id}`} className="card flex flex-wrap items-center justify-between gap-2 hover:border-brand-500">
      <div><b>{fmtTime(a.startsAt)} · {a.patient.user.firstName} {a.patient.user.lastName}</b><p className="text-xs text-slate-500">{a.type === 'VIRTUAL' ? 'Videoconsulta' : 'Presencial'}{a.reason ? ` · ${a.reason}` : ''}</p></div><span className="flex gap-2">{(() => { const { due } = balanceOf(a.fee, a.collections); return a.fee != null && !a.status.startsWith('CANCELLED') && (due ? <span className="badge bg-[#FFF1E6] text-[#B4540A]">Debe {money(due, doctor.currency)}</span> : <span className="badge bg-teal-500/10 text-teal-700">Pagado</span>); })()}<span className={`badge ${cls}`}>{label}</span></span></Link>; })}
      {appts.length === 0 && <p className="text-sm text-slate-500">No hay turnos este día.</p>}</div>
    {isDoctor && <div className="grid gap-4 lg:grid-cols-2">
      <section className="card"><h2 className="mb-3 font-bold text-brand-900">Horarios de atención</h2>
        <ul className="mb-4 space-y-1 text-sm">{rules.map((r) => <li key={r.id} className="flex items-center justify-between rounded-lg bg-mist px-3 py-1.5"><span>{DAYS[r.weekday]} {hm(r.startMin)}–{hm(r.endMin)} · {r.type === 'VIRTUAL' ? 'Virtual' : 'Presencial'}</span>
          <form action={removeAvailability}><input type="hidden" name="id" value={r.id} /><button className="text-xs text-red-600">Quitar</button></form></li>)}{rules.length === 0 && <li className="text-slate-500">Todavía no configuraste horarios.</li>}</ul>
        <Form action={addAvailability} submit="Agregar horario"><div className="grid grid-cols-2 gap-3">
          <div><label className="label">Día</label><select name="weekday" className="input">{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></div>
          <div><label className="label">Modalidad</label><select name="type" className="input"><option value="IN_PERSON">Presencial</option><option value="VIRTUAL">Virtual</option></select></div>
          <div><label className="label">Desde</label><input type="time" name="start" defaultValue="09:00" className="input" required /></div>
          <div><label className="label">Hasta</label><input type="time" name="end" defaultValue="13:00" className="input" required /></div></div></Form></section>
      <section className="card"><h2 className="mb-3 font-bold text-brand-900">Bloqueos y vacaciones</h2>
        <ul className="mb-4 space-y-1 text-sm">{blocks.map((b) => <li key={b.id} className="flex items-center justify-between rounded-lg bg-mist px-3 py-1.5"><span>{fmtDateTime(b.startsAt)} → {fmtDateTime(b.endsAt)} {b.reason && `· ${b.reason}`}</span>
          <form action={removeTimeBlock}><input type="hidden" name="id" value={b.id} /><button className="text-xs text-red-600">Quitar</button></form></li>)}{blocks.length === 0 && <li className="text-slate-500">Sin bloqueos.</li>}</ul>
        <Form action={addTimeBlock} submit="Bloquear"><div className="grid grid-cols-2 gap-3">
          <div><label className="label">Desde</label><input type="datetime-local" name="from" className="input" required /></div>
          <div><label className="label">Hasta</label><input type="datetime-local" name="to" className="input" required /></div></div>
          <input name="reason" placeholder="Motivo (vacaciones, descanso…)" className="input" /></Form></section></div>}</>);
}
