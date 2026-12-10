import { db } from '@/lib/db';
const DAY = 86_400_000;
/**
 * Retención de datos NO clínicos (la historia clínica NO se borra: mínimo 10 años, Ley 26.529).
 * Plazos publicados en la Política de Privacidad (src/modules/legal/documents.ts): mantenerlos sincronizados.
 */
export async function runRetention(now = new Date()) {
  const ago = (d: number) => new Date(now.getTime() - d * DAY);
  const [signals, chats, mails, tokens, buckets] = await Promise.all([
    db.callSignal.deleteMany({ where: { createdAt: { lt: ago(30) } } }),
    db.chatMessage.deleteMany({ where: { createdAt: { lt: ago(30) } } }),
    db.emailOutbox.deleteMany({ where: { createdAt: { lt: ago(180) } } }),
    db.passwordReset.deleteMany({ where: { OR: [{ expiresAt: { lt: ago(1) } }, { usedAt: { lt: ago(1) } }] } }),
    db.rateBucket.deleteMany({ where: { resetAt: { lt: now } } }),
  ]);
  return { callSignals: signals.count, chatMessages: chats.count, emails: mails.count, tokens: tokens.count, rateBuckets: buckets.count };
}
