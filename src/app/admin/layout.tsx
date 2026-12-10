import { requireRole } from '@/lib/session';
import { Shell } from '@/components/Shell';
export default async function L({ children }: { children: React.ReactNode }) {
  const s = await requireRole('ADMIN', 'SUPPORT');
  return <Shell area="Administración" name={s.name} nav={[['/admin', 'Verificaciones'], ['/admin/planes', 'Planes y límites'], ['/admin/suscripciones', 'Suscripciones'], ['/admin/opiniones', 'Opiniones'], ['/admin/auditoria', 'Auditoría']]}>{children}</Shell>;
}
