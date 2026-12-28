import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { patientReschedule } from '@/modules/agenda/actions';
import { PATIENT_DAYS } from '@/modules/agenda/service';
import { SlotForm, freeDays, dayLabel } from '@/components/SlotForm';

export default async function Reprogramar({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dia?: string }> }) {
  const s = await requireRole('PATIENT'); const { id } = await params; const { dia } = await searchParams;
  const a = await db.appointment.findFirst({ where: { id, patient: { userId: s.uid }, status: { in: ['SCHEDULED', 'CONFIRMED'] }, startsAt: { gt: new Date() } }, include: { doctor: { include: { user: true } } } });
  if (!a) notFound();
  const free = await freeDays(a.doctorId, dia, { horizon: PATIENT_DAYS, type: a.type });
  return (<><PageTitle title="Reprogramar turno" sub={`Dr/a. ${a.doctor.user.firstName} ${a.doctor.user.lastName} · hoy es el ${fmtDateTime(a.startsAt)}`} />
    <div className="card max-w-2xl space-y-4">
      {free.days.length ? <><form className="flex flex-wrap items-end gap-2"><div><label className="label" htmlFor="dia">Día</label><select id="dia" name="dia" defaultValue={free.chosen} className="input">{free.days.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}</select></div><button className="btn-ghost">Ver horarios</button></form>
        <SlotForm key={free.chosen} action={patientReschedule} slots={free.slots} hidden={{ id: a.id }} submit={`Pasar mi turno al ${dayLabel(free.chosen!)}`} /></>
        : <p className="text-sm text-slate-500">No hay otros horarios disponibles en los próximos {PATIENT_DAYS} días.</p>}
      <Link href="/paciente/turnos" className="text-sm font-semibold text-brand-600">Volver sin cambiar</Link></div></>);
}
