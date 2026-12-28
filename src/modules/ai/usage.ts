import { db } from '@/lib/db';
import { DEFAULT_AI_TOKENS, type PlanLimits } from '@/modules/billing/limits';

const period = () => new Date().toISOString().slice(0, 7);

/** ¿Se alcanzó el tope mensual de tokens del plan? (Sólo aplica a la clave de la plataforma, no a la cuenta propia del profesional.) */
export async function overTokenCap(doctorId: string, limits: PlanLimits) {
  const used = await db.usageCounter.findUnique({ where: { doctorId_metric_period: { doctorId, metric: 'ai_tokens', period: period() } } });
  return Number(used?.value ?? 0) >= (limits.aiTokensMonthly || DEFAULT_AI_TOKENS);
}
export async function trackUsage(doctorId: string, u: { provider: string; model: string; tokensIn: number; tokensOut: number }) {
  const n = u.tokensIn + u.tokensOut;
  await db.aiUsage.create({ data: { doctorId, provider: u.provider, model: u.model, tokensIn: u.tokensIn, tokensOut: u.tokensOut } });
  await db.usageCounter.upsert({ where: { doctorId_metric_period: { doctorId, metric: 'ai_tokens', period: period() } },
    create: { doctorId, metric: 'ai_tokens', period: period(), value: n }, update: { value: { increment: n } } });
}
