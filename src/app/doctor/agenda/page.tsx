import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { Form } from '@/components/ui';
import { addAvailability, removeAvailability, addTimeBlock, removeTimeBlock, cancelAppointment } from '@/modules/agenda/actions';
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export default async function Agenda() {
  const { doctor } = await currentDoctor();
  const [rules, blocks, appts] = await Promise.all([
    db.availabilityRule.findMany({ where: { doctorId: doctor.id }, orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }] }),
    db.timeBlock.findMany({ where: { doctorId: doctor.id, endsAt: { gt: new Date() } }, orderBy: { startsAt: 'asc' } }),
    db.appointment.findMany({ where: { doctorId: doctor.id, startsAt: { gte: new Date() }, status: { in: ['SCHEDULED', 'CONFIRMED'] } }, orderBy: { startsAt: 'asc' }, take: 50, include: { patient: { include: { user: true } } } }),
  ]);
  return (<><PageTitle title="Agenda" sub={`Turnos de ${doctor.slotMinutes} minutos. Los pacientes reservan sólo en tus horarios libres, sin superposiciones.`} />
    <div className="grid gap-4 lg:grid-cols-2">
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
          <input name="reason" placeholder="Motivo (vacaciones, descanso…)" className="input" /></Form></section></div>
    <h2 className="mb-2 mt-8 font-bold text-brand-900">Próximos turnos</h2>
    <div className="space-y-2">{appts.map((a) => <div key={a.id} className="card flex flex-wrap items-center justify-between gap-2"><div><b>{fmtDateTime(a.startsAt)} · {a.patient.user.firstName} {a.patient.user.lastName}</b><p className="text-xs text-slate-500">{a.type === 'VIRTUAL' ? 'Videoconsulta' : 'Presencial'} · {a.status}{a.reason ? ` · ${a.reason}` : ''}</p></div>
      <div className="flex items-center gap-3">{a.type === 'VIRTUAL' && <a href={`/doctor/videoconsulta/${a.id}`} className="btn-accent">Sala virtual</a>}<form action={cancelAppointment}><input type="hidden" name="id" value={a.id} /><button className="text-sm font-semibold text-red-600">Cancelar turno</button></form></div></div>)}{appts.length === 0 && <p className="text-sm text-slate-500">Sin turnos próximos.</p>}</div></>);
}
