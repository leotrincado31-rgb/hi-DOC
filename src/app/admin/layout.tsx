import { requireRole } from '@/lib/session';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { Shell } from '@/components/Shell';
export default async function L({ children }: { children: React.ReactNode }) {
  const s = await requireRole('ADMIN', 'SUPPORT');
  // 2FA obligatorio para administración (producción, o con REQUIRE_ADMIN_2FA=1)
  if (process.env.NODE_ENV === 'production' ? process.env.REQUIRE_ADMIN_2FA !== '0' : process.env.REQUIRE_ADMIN_2FA === '1') {
    const u = await db.user.findUniqueOrThrow({ where: { id: s.uid }, select: { totpEnabled: true } });
    if (!u.totpEnabled) redirect('/cuenta/seguridad?obligatorio=1');
  }
  return <Shell area="Administración" name={s.name} nav={[['/admin', 'Verificaciones'], ['/admin/planes', 'Planes y límites'], ['/admin/suscripciones', 'Suscripciones'], ['/admin/opiniones', 'Opiniones'], ['/admin/sugerencias', 'Sugerencias'], ['/admin/auditoria', 'Auditoría'], ['/cuenta/seguridad', 'Seguridad']]}>{children}</Shell>;
}
