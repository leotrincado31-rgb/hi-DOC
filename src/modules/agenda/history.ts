import { db } from '@/lib/db';
import { fmtDateTime, money } from '@/components/Shell';
import { METHOD_LABEL, type Method } from '@/modules/collections/methods';

const STATUS: Record<string, string> = { CONFIRMED: 'confirmado', NO_SHOW: 'ausente', COMPLETED: 'atendido' };
const NOTICE: Record<string, string> = { APPT_CONFIRM: 'Aviso de confirmación', APPT_CANCEL: 'Aviso de cancelación', APPT_RESCHEDULE: 'Aviso de reprogramación', APPT_RESCHEDULE_DR: 'Aviso al profesional', APPT_REMINDER: 'Recordatorio' };
const DELIVERY: Record<string, string> = { SENT: 'enviado por email', PENDING: 'pendiente', FAILED: 'falló el envío', NOT_CONFIGURED: 'NO enviado: falta configurar el email' };

/** Cambios del turno (auditoría) y avisos al paciente (bandeja de salida), del más viejo al más nuevo. */
export async function appointmentHistory(id: string) {
  const [logs, mails] = await Promise.all([
    db.auditLog.findMany({ where: { entity: 'Appointment', entityId: id, action: { startsWith: 'APPT_' } }, include: { user: true } }),
    db.emailOutbox.findMany({ where: { kind: { in: Object.keys(NOTICE) }, OR: [{ refId: id }, { refId: { startsWith: `${id}:` } }] } }),
  ]);
  return [
    ...logs.map((l) => {
      const m = (l.meta ?? {}) as { from?: string; to?: string; status?: string; amount?: number; method?: Method };
      const paid = () => `${money(m.amount)}${m.method ? ` (${METHOD_LABEL[m.method].toLowerCase()})` : ''}`;
      const what = l.action === 'APPT_PAYMENT' ? `Cobro de ${paid()}` : l.action === 'APPT_PAYMENT_VOID' ? `Cobro anulado: ${paid()}` : l.action === 'APPT_FEE' ? `Valor de la consulta: ${money(m.amount)}`
        : l.action === 'APPT_WHATSAPP' ? 'Recordatorio abierto en WhatsApp' : l.action === 'APPT_BOOK' ? 'Turno creado' : l.action === 'APPT_CANCEL' ? 'Turno cancelado'
        : l.action === 'APPT_RESCHEDULE' ? `Reprogramado${m.from && m.to ? `: de ${fmtDateTime(new Date(m.from))} a ${fmtDateTime(new Date(m.to))}` : ''}`
        : `Marcado como ${STATUS[m.status ?? ''] ?? m.status}`;
      return { at: l.createdAt, text: what, by: l.user ? `${l.user.firstName} ${l.user.lastName}` : '' };
    }),
    ...mails.map((e) => ({ at: e.createdAt, text: `${NOTICE[e.kind]}: ${DELIVERY[e.status] ?? e.status}`, by: '' })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
}
