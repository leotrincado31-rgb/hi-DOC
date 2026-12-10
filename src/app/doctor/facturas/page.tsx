import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { decryptField } from '@/lib/crypto';
import { PageTitle } from '@/components/Shell';
import { markInvoiceSent } from '@/modules/billing/invoice-actions';
export const metadata = { title: 'Facturas' };
const COND: Record<string, string> = { CONSUMIDOR_FINAL: 'Consumidor final', MONOTRIBUTO: 'Monotributista', RESP_INSCRIPTO: 'Responsable inscripto', EXENTO: 'Exento' };
const fmt = (d: Date) => new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(d);
export default async function Facturas() {
  const { doctor } = await currentDoctor();
  const rows = await db.appointment.findMany({ where: { doctorId: doctor.id, invoiceStatus: { in: ['REQUESTED', 'SENT'] } }, orderBy: { startsAt: 'desc' }, take: 100 });
  const pend = rows.filter((r) => r.invoiceStatus === 'REQUESTED');
  return (<><PageTitle title="Facturas" sub="Los pacientes que piden factura te dejan sus datos acá. Emitila desde ARCA/AFIP (o tu sistema) y marcala como enviada." />
    <p className="mb-3 text-sm text-slate-600">{pend.length} pendiente(s). HI DOC! no emite ni envía facturas: sólo registra la solicitud.</p>
    <div className="space-y-2">{rows.length === 0 && <p className="card text-sm text-slate-500">Todavía no hay solicitudes de factura.</p>}
      {rows.map((a) => <div key={a.id} className="card flex flex-wrap items-center justify-between gap-3 text-sm">
        <div><b>{a.invoiceName}</b> · {a.invoiceTaxIdEnc ? <span className="select-all">{decryptField(a.invoiceTaxIdEnc)}</span> : '—'}<p className="text-slate-500">{COND[a.invoiceCondition ?? ''] ?? '—'} · Turno {fmt(a.startsAt)}</p></div>
        {a.invoiceStatus === 'REQUESTED'
          ? <form action={markInvoiceSent} className="flex items-center gap-2"><input type="hidden" name="id" value={a.id} /><input name="note" className="input w-40" placeholder="N.º comprobante (opc.)" maxLength={40} /><button className="btn-accent">Marcar enviada</button></form>
          : <span className="badge bg-teal-500/10 text-teal-600">Enviada {a.invoiceSentAt ? fmt(a.invoiceSentAt) : ''}{a.invoiceNote ? ` · ${a.invoiceNote}` : ''}</span>}</div>)}</div></>);
}
