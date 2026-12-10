'use server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { currentDoctor } from '@/modules/clinical/access';
/** El médico informa que ya emitió y envió la factura (por fuera de la app: ARCA/AFIP). HI DOC! sólo lleva el registro. */
export async function markInvoiceSent(fd: FormData) {
  const { session, doctor } = await currentDoctor();
  const note = String(fd.get('note') ?? '').trim().slice(0, 40) || null;
  const r = await db.appointment.updateMany({ where: { id: String(fd.get('id')), doctorId: doctor.id, invoiceStatus: 'REQUESTED' }, data: { invoiceStatus: 'SENT', invoiceSentAt: new Date(), invoiceNote: note } });
  if (r.count) await audit(session.uid, 'INVOICE_MARK_SENT', 'Appointment', String(fd.get('id')));
  revalidatePath('/doctor/facturas');
}
