import { db } from './db';

/**
 * Emails transaccionales. Se registran SIEMPRE en EmailOutbox (trazabilidad).
 * Con RESEND_API_KEY se envían por Resend; sin ella quedan en NOT_CONFIGURED (no se simula el envío).
 * Regla: nunca incluir contenido clínico en un email; sólo datos de turno.
 */
export async function queueEmail(kind: string, refId: string, toEmail: string, subject: string, body: string) {
  const exists = await db.emailOutbox.findUnique({ where: { kind_refId: { kind, refId } } });
  if (exists) return exists;
  const row = await db.emailOutbox.create({ data: { kind, refId, toEmail, subject, body } });
  const key = process.env.RESEND_API_KEY;
  if (!key) return db.emailOutbox.update({ where: { id: row.id }, data: { status: 'NOT_CONFIGURED' } });
  try {
    const send = () => fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM ?? 'HI DOC! <no-reply@hidoc.app>', to: [toEmail], subject, text: body }),
    });
    let r = await send();
    for (let i = 0; r.status === 429 && i < 3; i++) { await new Promise((ok) => setTimeout(ok, 1000)); r = await send(); } // límite por segundo
    if (!r.ok) throw new Error(`Resend ${r.status}`);
    return db.emailOutbox.update({ where: { id: row.id }, data: { status: 'SENT', sentAt: new Date() } });
  } catch (e) {
    return db.emailOutbox.update({ where: { id: row.id }, data: { status: 'FAILED', error: String(e).slice(0, 200) } });
  }
}
export const emailConfigured = () => !!process.env.RESEND_API_KEY;
