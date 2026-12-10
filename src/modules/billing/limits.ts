import { db } from '@/lib/db';
import { isPaidActive } from './service';

export type PlanLimits = { aiEnabled: boolean; storageMb: number; videoMinutesMonthly: number; maxDocsPerMonth: number; aiTokensMonthly?: number };
export const DEFAULT_FREE: PlanLimits = { aiEnabled: false, storageMb: 500, videoMinutesMonthly: 300, maxDocsPerMonth: 100, aiTokensMonthly: 0 };
export const DEFAULT_AI_TOKENS = 1_000_000; // si el plan habilita IA y no define tope

/**
 * Límites vigentes del médico. Se leen de la BD (editables desde el panel admin sin tocar código) y se evalúa el
 * VENCIMIENTO en cada lectura: un plan pago vencido/cancelado/impago fuera de gracia vuelve a los límites de Free.
 */
export async function limitsFor(doctorId: string): Promise<PlanLimits> {
  const sub = await db.subscription.findUnique({ where: { doctorId }, include: { plan: true } });
  if (sub && isPaidActive(sub)) {
    const own = sub.plan.limits as Partial<PlanLimits>;
    const m = { ...DEFAULT_FREE, ...own };
    // Plan con IA que no define tope de tokens → tope por defecto (no heredar el 0 de Free)
    if (m.aiEnabled && !(own.aiTokensMonthly && own.aiTokensMonthly > 0)) m.aiTokensMonthly = DEFAULT_AI_TOKENS;
    return m;
  }
  const free = await db.plan.findUnique({ where: { code: 'FREE' } });
  return { ...DEFAULT_FREE, ...((free?.limits as Partial<PlanLimits> | undefined) ?? {}) };
}
