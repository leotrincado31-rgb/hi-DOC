import Link from 'next/link';
import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { doctorBook } from '@/modules/agenda/actions';
import { SlotForm, freeDays, dayLabel } from '@/components/SlotForm';

export default async function NuevoTurno({ searchParams }: { searchParams: Promise<{ paciente?: string; dia?: string }> }) {
  const { doctor } = await currentDoctor(); const { paciente, dia } = await searchParams;
  const grants = await db.patientAccessGrant.findMany({ where: { doctorId: doctor.id, revokedAt: null }, include: { patient: { include: { user: true } } }, orderBy: { patient: { user: { lastName: 'asc' } } } });
  const chosenPatient = grants.find((g) => g.patientId === paciente);
  const { days, chosen, slots } = await freeDays(doctor.id, dia);
  return (<><PageTitle title="Dar un turno" />
    <div className="card max-w-2xl space-y-4">
      <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div><label className="label" htmlFor="paciente">Paciente</label><select id="paciente" name="paciente" defaultValue={chosenPatient?.patientId ?? ''} className="input" required>
          <option value="" disabled>Elegí un paciente</option>{grants.map((g) => <option key={g.patientId} value={g.patientId}>{g.patient.user.lastName}, {g.patient.user.firstName}{g.patient.documentNumber ? ` · ${g.patient.documentNumber}` : ''}</option>)}</select></div>
        <div><label className="label" htmlFor="dia">Día</label><select id="dia" name="dia" defaultValue={chosen} className="input">{days.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}</select></div>
        <button className="btn-ghost">Ver horarios</button></form>
      <Link href="/doctor/pacientes/nuevo" className="text-sm font-semibold text-brand-600">No está en la lista: cargar paciente nuevo</Link>
      {!days.length && <p className="text-sm text-slate-500">No hay horarios libres. Revisá tus <Link href="/doctor/agenda" className="underline">horarios de atención</Link>.</p>}
      {chosenPatient && !!slots.length && <SlotForm key={`${chosenPatient.patientId}-${chosen}`} action={doctorBook} slots={slots} hidden={{ patientId: chosenPatient.patientId }} submit={`Dar turno el ${dayLabel(chosen!)}`}>
        <div><label className="label" htmlFor="reason">Motivo (opcional)</label><input id="reason" name="reason" className="input" maxLength={300} /></div></SlotForm>}
    </div></>);
}
