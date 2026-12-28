import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { encryptField, decryptField } from '@/lib/crypto';
import { balanceOf } from '@/modules/collections/methods';
import { createPreference, getMe, getPayment, searchPayments, MpError, type MpPayment } from './api';

/**
 * Pago online del turno, en la cuenta del profesional (Checkout Pro).
 * Regla central: un pago sólo se registra con lo que responde la API de Mercado Pago, nunca con lo que dice
 * la notificación ni la dirección de regreso. A Mercado Pago no viaja ningún dato del paciente.
 */
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });
const PAYABLE = ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'];
const DOWN = 'No pude comunicarme con Mercado Pago. Probá de nuevo en un momento.';

export async function connectAccount(uid: string, doctorId: string, raw: string): Promise<Result> {
  const token = raw.trim();
  if (!/^(APP_USR|TEST)-[\w-]{20,200}$/.test(token)) return fail('Eso no parece un Access Token (empieza con APP_USR- o TEST-).');
  let me;
  try { me = await getMe(token); } catch (e) { return fail(e instanceof MpError && [400, 401, 403].includes(e.status) ? 'Mercado Pago rechazó ese token.' : DOWN); }
  const data = { tokenEnc: encryptField(token)!, tokenLast4: token.slice(-4), accountId: String(me.id), nickname: me.nickname ?? null };
  await db.mercadoPagoAccount.upsert({ where: { doctorId }, update: data, create: { doctorId, ...data } });
  await audit(uid, 'MP_CONNECT', 'Doctor', doctorId);
  return { ok: true };
}

export async function disconnectAccount(uid: string, doctorId: string) {
  await db.mercadoPagoAccount.deleteMany({ where: { doctorId } });
  await audit(uid, 'MP_DISCONNECT', 'Doctor', doctorId);
}

/** Devuelve el link por el saldo del turno. Reutiliza el ya creado si el importe no cambió. */
export async function paymentLink(uid: string, where: { id: string; doctorId?: string; patientId?: string }): Promise<Result<{ url: string }>> {
  const a = await db.appointment.findFirst({ where, include: { collections: true, doctor: { include: { user: true, mercadoPago: true } } } });
  if (!a) return fail('No encontré ese turno.');
  const acc = a.doctor.mercadoPago;
  if (!acc) return fail('El profesional no tiene Mercado Pago conectado.');
  if (!PAYABLE.includes(a.status)) return fail('Este turno no admite pagos.');
  if (a.doctor.currency !== 'ARS') return fail('Mercado Pago sólo está habilitado para pesos.');
  const fee = a.fee ?? a.doctor.consultationFee;
  if (!fee) return fail('Cargá primero el valor de la consulta.');
  const amount = balanceOf(fee, a.collections).due!;
  if (!amount) return fail('Este turno ya está pagado.');
  const prior = await db.mpCharge.findFirst({ where: { appointmentId: a.id, amount, accountId: acc.accountId }, orderBy: { createdAt: 'desc' } });
  if (prior) return { ok: true, url: prior.url };

  const token = decryptField(acc.tokenEnc)!;
  const app = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const id = `hd_${crypto.randomUUID().replace(/-/g, '')}`;
  const back = `${app}/pago/resultado?c=${id}`;
  let pref;
  try {
    pref = await createPreference(token, {
      items: [{ id, title: `Consulta con Dr/a. ${a.doctor.user.firstName} ${a.doctor.user.lastName}`, quantity: 1, unit_price: amount, currency_id: 'ARS' }],
      external_reference: id,
      back_urls: { success: back, pending: back, failure: back },
      // Mercado Pago exige direcciones públicas https para volver solo y para avisar
      ...(app.startsWith('https://') ? { auto_return: 'approved', notification_url: `${app}/api/mercadopago/webhook?d=${a.doctorId}&source_news=webhooks` } : {}),
    });
  } catch { return fail(DOWN); }
  const url = (token.startsWith('TEST-') && pref.sandbox_init_point) || pref.init_point;
  if (!url?.startsWith('https://')) return fail(DOWN);
  await db.mpCharge.create({ data: { id, appointmentId: a.id, amount, url, accountId: acc.accountId, createdBy: uid } });
  await audit(uid, 'MP_LINK', 'Appointment', a.id, { amount });
  return { ok: true, url };
}

/** Lleva a los cobros lo que Mercado Pago dice de un pago: aprobado, devuelto o desconocido. Idempotente. */
async function apply(doctorId: string, accountId: string, p: MpPayment) {
  const charge = p.external_reference ? await db.mpCharge.findUnique({ where: { id: p.external_reference }, include: { appointment: true } }) : null;
  if (!charge || charge.appointment.doctorId !== doctorId || charge.accountId !== accountId) return 'ignored';
  if (p.currency_id !== 'ARS' || (p.collector_id != null && String(p.collector_id) !== accountId)) return 'ignored';
  const externalId = `mp:${p.id}`;
  const net = Math.round(p.transaction_amount - (p.transaction_amount_refunded ?? 0));
  const appointmentId = charge.appointmentId;
  const existing = await db.collection.findFirst({ where: { externalId } });

  if (['refunded', 'charged_back', 'cancelled'].includes(p.status) || (p.status === 'approved' && net <= 0)) {
    if (!existing || existing.voidedAt) return 'ignored';
    await db.collection.update({ where: { id: existing.id }, data: { voidedAt: new Date(), voidedBy: 'mercadopago', voidReason: p.status === 'charged_back' ? 'Contracargo en Mercado Pago' : 'Devuelto en Mercado Pago' } });
    await audit(null, 'APPT_PAYMENT_VOID', 'Appointment', appointmentId, { amount: existing.amount, method: 'MERCADOPAGO' });
    return 'voided';
  }
  if (p.status !== 'approved') return 'pending';
  if (existing) {
    if (!existing.voidedAt && existing.amount !== net) await db.collection.update({ where: { id: existing.id }, data: { amount: net, note: 'Devolución parcial en Mercado Pago' } });
    return 'paid';
  }
  const collectionId = `mpc_${crypto.randomUUID()}`;
  try {
    await db.$transaction([
      db.mpPayment.create({ data: { id: externalId, collectionId } }),
      // La plata ya entró: se registra aunque el turno se haya cancelado o cobrado por otro medio mientras tanto
      db.collection.create({ data: { id: collectionId, appointmentId, amount: net, method: 'MERCADOPAGO', externalId, createdBy: 'mercadopago', note: `Operación ${p.id}` } }),
      db.appointment.updateMany({ where: { id: appointmentId, fee: null }, data: { fee: charge.appointment.fee ?? (await db.doctor.findUnique({ where: { id: doctorId } }))?.consultationFee ?? net } }),
    ]);
  } catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return 'paid'; throw e; }
  await audit(null, 'APPT_PAYMENT', 'Appointment', appointmentId, { amount: net, method: 'MERCADOPAGO' });
  return 'paid';
}

async function account(doctorId: string) {
  const acc = await db.mercadoPagoAccount.findUnique({ where: { doctorId } });
  return acc && { ...acc, token: decryptField(acc.tokenEnc)! };
}

export async function syncPayment(doctorId: string, paymentId: string) {
  const acc = await account(doctorId);
  if (!acc || !/^\d{1,20}$/.test(paymentId)) return 'ignored';
  try { return await apply(doctorId, acc.accountId, await getPayment(acc.token, paymentId)); }
  catch (e) { if (e instanceof MpError && e.status === 404) return 'ignored'; throw e; }
}

/** Consulta los links del turno: cubre notificaciones perdidas y devoluciones. */
export async function syncAppointment(doctorId: string, appointmentId: string): Promise<Result> {
  const acc = await account(doctorId);
  if (!acc) return fail('No tenés Mercado Pago conectado.');
  const charges = await db.mpCharge.findMany({ where: { appointmentId, appointment: { doctorId } }, orderBy: { createdAt: 'desc' }, take: 10 });
  try { for (const c of charges) for (const p of await searchPayments(acc.token, c.id)) await apply(doctorId, acc.accountId, p); }
  catch { return fail(DOWN); }
  return { ok: true };
}
