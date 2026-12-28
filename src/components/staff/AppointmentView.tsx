import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { canAccessPatient } from '@/modules/clinical/access';
import type { Staff } from '@/modules/staff/access';
import { PageTitle, fmtDateTime } from '@/components/Shell';
import { cancelAppointment, setAppointmentStatus, doctorReschedule } from '@/modules/agenda/actions';
import { startEncounter } from '@/modules/clinical/actions';
import { appointmentHistory } from '@/modules/agenda/history';
import { patientEmail } from '@/modules/patients/contact';
import { CollectionPanel } from '@/components/CollectionPanel';
import { OnlinePay } from '@/components/OnlinePay';
import { balanceOf } from '@/modules/collections/methods';
import { SlotForm, freeDays, dayLabel } from '@/components/SlotForm';
import { ConfirmButton } from '@/components/ConfirmButton';
import { STATUS_BADGE } from '@/app/doctor/agenda/status';

export async function AppointmentView({ staff, id, dia }: { staff: Staff; id: string; dia?: string }) {
  const { doctor, base, isDoctor } = staff;
  const a = await db.appointment.findUnique({ where: { id }, include: { patient: { include: { user: true } }, collections: { orderBy: { createdAt: 'asc' } }, mpCharges: { orderBy: { createdAt: 'desc' } } } });
  if (!a || a.doctorId !== doctor.id) notFound();
  const access = await canAccessPatient(doctor.id, a.patientId);
  const open = a.status === 'SCHEDULED' || a.status === 'CONFIRMED';
  const future = a.startsAt > new Date();
  const [history, free] = await Promise.all([appointmentHistory(id), open && future ? freeDays(doctor.id, dia) : null]);
  const [label, cls] = STATUS_BADGE[a.status];
  const name = `${a.patient.user.firstName} ${a.patient.user.lastName}`;
  const mp = await db.mercadoPagoAccount.findUnique({ where: { doctorId: doctor.id }, select: { accountId: true } });
  const { due } = balanceOf(a.fee ?? doctor.consultationFee, a.collections);
  const cancelled = a.status.startsWith('CANCELLED');
  const payable = !!mp && !cancelled && a.status !== 'NO_SHOW' && !!due;
  const link = payable ? a.mpCharges.find((c) => c.amount === due && c.accountId === mp.accountId)?.url ?? null : null;
  const status = (value: string, text: string) => <form action={setAppointmentStatus}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value={value} /><button className="btn-ghost">{text}</button></form>;
  return (<><PageTitle title={name} sub={`${fmtDateTime(a.startsAt)} · ${a.type === 'VIRTUAL' ? 'Videoconsulta' : 'Presencial'}`} />
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card space-y-3">
        <p><span className={`badge ${cls}`}>{label}</span></p>
        <p className="text-sm">{a.reason || 'Sin motivo cargado'}</p>
        <p className="text-sm text-slate-500">{[a.patient.user.phone, patientEmail(a.patient)].filter(Boolean).join(' · ') || 'Sin contacto cargado'}</p>
        <div className="flex flex-wrap gap-2">
          {isDoctor && access && <Link className="btn-ghost" href={`/doctor/pacientes/${a.patientId}`}>Historia clínica</Link>}
          {isDoctor && access && (open || a.status === 'IN_PROGRESS') && (a.type === 'VIRTUAL' ? <Link className="btn-accent" href={`/doctor/videoconsulta/${a.id}`}>Entrar a la sala</Link>
            : <form action={startEncounter}><input type="hidden" name="patientId" value={a.patientId} /><input type="hidden" name="appointmentId" value={a.id} /><button className="btn-primary">Iniciar consulta</button></form>)}
          {a.status === 'SCHEDULED' && status('CONFIRMED', 'Confirmar')}
          {isDoctor && a.status === 'IN_PROGRESS' && status('COMPLETED', 'Marcar atendido')}
          {open && !future && status('NO_SHOW', 'Marcar ausente')}
          {open && <ConfirmButton action={cancelAppointment} id={a.id} message={`¿Cancelar el turno de ${name}?`}>Cancelar turno</ConfirmButton>}
        </div>
      </section>
      <section className="card"><h2 className="mb-2 font-bold text-brand-900">Historial</h2>
        <ul className="space-y-1.5 text-sm">{history.map((h, i) => <li key={i}>{h.text}<span className="block text-xs text-slate-500">{fmtDateTime(h.at)}{h.by && ` · ${h.by}`}</span></li>)}
          {!history.length && <li className="text-slate-500">Sin movimientos registrados.</li>}</ul></section>
      <CollectionPanel appointmentId={a.id} fee={a.fee} suggestedFee={doctor.consultationFee} currency={doctor.currency} canManage={isDoctor} list={a.collections} cancelled={cancelled}
        online={mp && (payable || a.mpCharges.length > 0) ? <OnlinePay key={link ?? 'sin-link'} appointmentId={a.id} link={link} canCreate={payable} hasCharges={a.mpCharges.length > 0} /> : null} />
      {free && access && <section className="card space-y-4 lg:col-span-2"><h2 className="font-bold text-brand-900">Reprogramar</h2>
        <form className="flex flex-wrap items-end gap-2"><div><label className="label" htmlFor="dia">Día</label><select id="dia" name="dia" defaultValue={free.chosen} className="input">{free.days.map((d) => <option key={d} value={d}>{dayLabel(d)}</option>)}</select></div><button className="btn-ghost">Ver horarios</button></form>
        {free.slots.length ? <SlotForm key={free.chosen} action={doctorReschedule} slots={free.slots} hidden={{ id: a.id }} submit={`Pasar el turno al ${dayLabel(free.chosen!)}`} /> : <p className="text-sm text-slate-500">No hay horarios libres.</p>}</section>}
    </div></>);
}
