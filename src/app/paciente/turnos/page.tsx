import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PayButton } from '@/components/PayButton';
import { balanceOf } from '@/modules/collections/methods';
import { PageTitle, fmtDateTime, money } from '@/components/Shell';
import { cancelAppointment } from '@/modules/agenda/actions';
const L: Record<string, string> = { SCHEDULED: 'Reservado', CONFIRMED: 'Confirmado', CANCELLED_BY_PATIENT: 'Cancelado por vos', CANCELLED_BY_DOCTOR: 'Cancelado por el profesional', NO_SHOW: 'Ausente', IN_PROGRESS: 'En curso', COMPLETED: 'Realizado' };
export default async function Turnos() {
  const s = await requireRole('PATIENT');
  const p = await db.patient.findUniqueOrThrow({ where: { userId: s.uid } });
  const list = await db.appointment.findMany({ where: { patientId: p.id }, orderBy: { startsAt: 'desc' }, include: { doctor: { include: { user: true, mercadoPago: { select: { accountId: true } } } }, review: true, collections: true } });
  return (<><PageTitle title="Mis turnos" />
    <div className="space-y-2">{list.map((a) => { const fee = a.fee ?? a.doctor.consultationFee; const { paid, due } = balanceOf(fee, a.collections);
      const payable = !!a.doctor.mercadoPago && a.doctor.currency === 'ARS' && !!due && !a.status.startsWith('CANCELLED') && a.status !== 'NO_SHOW';
      return <div key={a.id} className="card flex flex-wrap items-center justify-between gap-2">
      <div><b>Dr/a. {a.doctor.user.firstName} {a.doctor.user.lastName}</b><p className="text-sm text-slate-500">{fmtDateTime(a.startsAt)} · {a.type === 'VIRTUAL' ? 'Videoconsulta' : 'Presencial'}</p></div>
      <div className="flex items-center gap-3"><span className="badge bg-brand-50 text-brand-700">{L[a.status]}</span>
        {a.invoiceStatus !== 'NONE' && <span className="badge bg-teal-500/10 text-teal-600" title="La emite el profesional por fuera de HI DOC!">{a.invoiceStatus === 'SENT' ? `Factura enviada${a.invoiceNote ? ' · ' + a.invoiceNote : ''}` : 'Factura solicitada'}</span>}
        {a.type === 'VIRTUAL' && ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'].includes(a.status) && <a href={`/paciente/videoconsulta/${a.id}`} className="btn-accent">Ingresar a la videoconsulta</a>}
        {a.status === 'COMPLETED' && !a.review && <a href={`/paciente/opinar/${a.id}`} className="text-sm font-semibold text-brand-600">Opinar</a>}
        {['SCHEDULED', 'CONFIRMED'].includes(a.status) && a.startsAt > new Date() && <><a href={`/paciente/turnos/${a.id}/reprogramar`} className="text-sm font-semibold text-brand-600">Reprogramar</a><form action={cancelAppointment}><input type="hidden" name="id" value={a.id} /><button className="text-sm font-semibold text-red-600">Cancelar</button></form></>}
        {paid > 0 && !due && <span className="badge bg-teal-500/10 text-teal-700">Pagado</span>}
        {payable && <PayButton id={a.id} label={`Pagar ${money(due, a.doctor.currency)} con Mercado Pago`} />}</div></div>; })}
      {list.length === 0 && <p className="text-sm text-slate-500">Todavía no reservaste turnos.</p>}</div></>);
}
