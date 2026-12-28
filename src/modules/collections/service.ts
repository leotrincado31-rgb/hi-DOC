import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { balanceOf, METHODS, type Method } from './methods';

/** Cobros en el consultorio. Es un registro interno: no mueve dinero ni emite comprobantes fiscales. */
type Actor = { uid: string; doctorId: string; secretary?: boolean };
const ONLY_DOCTOR = 'Sólo el profesional puede anular cobros o cambiar el valor.';
export type CollectResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): CollectResult => ({ ok: false, error });
const CANCELLED = ['CANCELLED_BY_DOCTOR', 'CANCELLED_BY_PATIENT'];

/** Bloquea el turno mientras se opera: dos clics o dos pantallas no pueden cobrar de más. */
async function withAppointment<T>(a: Actor, id: string, fn: (tx: Prisma.TransactionClient, appt: { fee: number | null; status: string }, list: { id: string; amount: number; voidedAt: Date | null }[]) => Promise<T>) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Appointment" WHERE id = ${id} AND "doctorId" = ${a.doctorId} FOR UPDATE`;
    const appt = await tx.appointment.findFirst({ where: { id, doctorId: a.doctorId }, include: { collections: true } });
    return appt ? fn(tx, appt, appt.collections) : null;
  });
}
const NOT_FOUND = 'No encontré ese turno en tu agenda.';

export async function setFee(a: Actor, id: string, fee: number): Promise<CollectResult> {
  if (a.secretary) return fail(ONLY_DOCTOR);
  const r = await withAppointment(a, id, async (tx, appt, list) => {
    if (CANCELLED.includes(appt.status)) return fail('El turno está cancelado.');
    const { paid } = balanceOf(fee, list);
    if (fee < paid) return fail(`Ya hay $${paid} cobrados: el valor no puede ser menor. Anulá un cobro primero.`);
    await tx.appointment.update({ where: { id }, data: { fee } });
    return { ok: true as const };
  }) ?? fail(NOT_FOUND);
  if (r.ok) await audit(a.uid, 'APPT_FEE', 'Appointment', id, { amount: fee });
  return r;
}

/** `fee` sirve para cargar el valor y cobrar en un solo paso cuando el turno todavía no lo tiene. */
export async function collect(a: Actor, id: string, input: { amount: number; method: string; note?: string; fee?: number }): Promise<CollectResult> {
  const { amount, method } = input;
  if (!Number.isInteger(amount) || amount <= 0) return fail('Ingresá un importe mayor a cero.');
  if (!(METHODS as readonly string[]).includes(method)) return fail('Elegí el medio de pago.');
  const r = await withAppointment(a, id, async (tx, appt, list) => {
    if (CANCELLED.includes(appt.status)) return fail('El turno está cancelado: no se pueden registrar cobros.');
    const fee = appt.fee ?? input.fee;
    if (fee == null) return fail('Cargá primero el valor de la consulta.');
    const { due } = balanceOf(fee, list);
    if (amount > due!) return fail(due ? `El saldo es $${due}: no se puede cobrar de más.` : 'Este turno ya está pagado.');
    if (appt.fee == null) await tx.appointment.update({ where: { id }, data: { fee } });
    await tx.collection.create({ data: { appointmentId: id, amount, method, note: input.note?.trim().slice(0, 200) || null, createdBy: a.uid } });
    return { ok: true as const };
  }) ?? fail(NOT_FOUND);
  if (r.ok) await audit(a.uid, 'APPT_PAYMENT', 'Appointment', id, { amount, method });
  return r;
}

/** Los cobros no se borran: se anulan con motivo y quedan a la vista. */
export async function voidCollection(a: Actor, collectionId: string, reason: string): Promise<CollectResult> {
  if (a.secretary) return fail(ONLY_DOCTOR);
  const why = reason.trim().slice(0, 200);
  if (why.length < 3) return fail('Escribí el motivo de la anulación.');
  const c = await db.collection.findFirst({ where: { id: collectionId, appointment: { doctorId: a.doctorId } } });
  if (!c) return fail('No encontré ese cobro.');
  if (c.externalId) return fail('Es un pago de Mercado Pago: devolvé el dinero desde tu cuenta y acá se anula solo al verificar.');
  const r = await db.collection.updateMany({ where: { id: c.id, voidedAt: null }, data: { voidedAt: new Date(), voidedBy: a.uid, voidReason: why } });
  if (!r.count) return fail('Ese cobro ya estaba anulado.');
  await audit(a.uid, 'APPT_PAYMENT_VOID', 'Appointment', c.appointmentId, { amount: c.amount, method: c.method });
  return { ok: true };
}
