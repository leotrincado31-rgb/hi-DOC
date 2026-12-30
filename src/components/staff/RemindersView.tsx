import Link from 'next/link';
import { db } from '@/lib/db';
import type { Staff } from '@/modules/staff/access';
import { PageTitle, fmtTime } from '@/components/Shell';
import { Form, Field } from '@/components/ui';
import { WhatsappButton } from '@/components/WhatsappButton';
import { dayLabel } from '@/components/SlotForm';
import { dayKey } from '@/modules/agenda/slots';
import { tomorrow } from '@/modules/agenda/reminders';
import { reminderText, waLink, waNumber } from '@/modules/agenda/whatsapp';
import { saveWhatsapp } from '@/modules/agenda/actions';
import { emailConfigured } from '@/lib/mail';
import { patientEmail } from '@/modules/patients/contact';

export async function RemindersView({ staff }: { staff: Staff }) {
  const { doctor, base, isDoctor } = staff;
  const { from, to } = tomorrow();
  const [list, place] = await Promise.all([
    db.appointment.findMany({ where: { doctorId: doctor.id, startsAt: { gte: from, lt: to }, status: { in: ['SCHEDULED', 'CONFIRMED'] } }, orderBy: { startsAt: 'asc' }, include: { patient: { include: { user: true } } } }),
    db.location.findFirst({ where: { doctorId: doctor.id } }),
  ]);
  const marks = await db.auditLog.findMany({ where: { entity: 'Appointment', action: 'APPT_WHATSAPP', entityId: { in: list.map((a) => a.id) } }, orderBy: { createdAt: 'asc' } });
  // Si el turno cambió de horario, el aviso anterior ya no cuenta
  const opened = new Map(marks.map((m) => [`${m.entityId}|${(m.meta as { startsAt?: string } | null)?.startsAt}`, m.createdAt]));
  const doctorName = `Dr/a. ${doctor.user.firstName} ${doctor.user.lastName}`;
  return (<><PageTitle title="Recordatorios" sub={`Turnos de mañana, ${dayLabel(dayKey(from))}`} />
    <p className="mb-4 text-sm text-slate-600">{emailConfigured() ? 'Los pacientes con email reciben un aviso automático el día anterior.' : 'El aviso automático por email no está activado en este sitio.'} El botón abre WhatsApp con el mensaje escrito y sale del número que tengas abierto en ese teléfono o computadora: usá el del consultorio.</p>
    <div className="mb-6 space-y-2">{list.map((a) => { const u = a.patient.user, n = waNumber(u.phone), at = opened.get(`${a.id}|${a.startsAt.toISOString()}`);
      return <div key={a.id} className="card flex flex-wrap items-center justify-between gap-3">
        <div><b>{fmtTime(a.startsAt)} · {u.firstName} {u.lastName}</b><p className="text-xs text-slate-500">{u.phone || 'Sin teléfono'} · {patientEmail(a.patient) ? 'con email' : 'sin email'}{at && ` · WhatsApp abierto a las ${fmtTime(at)}`}</p></div>
        {n ? <WhatsappButton id={a.id} again={!!at} href={waLink(n, reminderText({ firstName: u.firstName, doctorName, startsAt: a.startsAt, virtual: a.type === 'VIRTUAL', address: place && `${place.address}, ${place.city}` }))} />
          : <Link href={`${base}/pacientes/${a.patientId}/datos`} className="text-sm font-semibold text-brand-600">{u.phone ? 'Corregir teléfono (falta código de área)' : 'Cargar teléfono'}</Link>}</div>; })}
      {!list.length && <p className="text-sm text-slate-500">No hay turnos para mañana.</p>}</div>
    {isDoctor ? <section className="card max-w-xl"><h2 className="mb-1 font-bold text-brand-900">WhatsApp del consultorio</h2>
      <p className="mb-3 text-sm text-slate-600">Va en los recordatorios por email, para que el paciente responda ahí si no puede ir.</p>
      <Form action={saveWhatsapp} submit="Guardar número"><Field label="Celular con código de área" name="whatsapp" type="tel" placeholder="264 412 3456" defaultValue={doctor.whatsapp ? `+${doctor.whatsapp}` : ''} /></Form></section>
      : <p className="text-sm text-slate-500">WhatsApp del consultorio: {doctor.whatsapp ? `+${doctor.whatsapp}` : 'lo carga el profesional'}.</p>}</>);
}
