import { db } from '@/lib/db';
/** Limitador persistente (compartido entre instancias). Atómico vía upsert SQL. true = permitido. */
export async function rateLimitDb(key: string, max: number, windowMs: number): Promise<boolean> {
  const resetAt = new Date(Date.now() + windowMs);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateBucket" ("key","count","resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateBucket"."resetAt" < now() THEN 1 ELSE "RateBucket"."count" + 1 END,
      "resetAt" = CASE WHEN "RateBucket"."resetAt" < now() THEN ${resetAt} ELSE "RateBucket"."resetAt" END
    RETURNING "count"`;
  return rows[0].count <= max;
}
export const purgeRateBuckets = () => db.rateBucket.deleteMany({ where: { resetAt: { lt: new Date() } } });
