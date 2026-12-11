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
  const [pend, fb] = await Promise.all([db.doctor.count({ where: { verification: 'PENDING' } }), db.feedback.count({ where: { status: 'NEW' } })]);
  return <Shell area="Administración" name={s.name} sub={s.role === 'ADMIN' ? 'Administrador' : 'Soporte'} nav={[
    { title: 'Gestión', items: [{ href: '/admin', label: 'Verificaciones', icon: 'check', badge: pend }, { href: '/admin/usuarios', label: 'Usuarios', icon: 'users' }, { href: '/admin/opiniones', label: 'Opiniones', icon: 'star' }, { href: '/admin/sugerencias', label: 'Sugerencias', icon: 'chat', badge: fb }] },
    { title: 'Comercial', items: [{ href: '/admin/planes', label: 'Planes y límites', icon: 'tag' }, { href: '/admin/suscripciones', label: 'Suscripciones', icon: 'card' }] },
    { title: 'Seguridad', items: [{ href: '/admin/auditoria', label: 'Auditoría', icon: 'list' }, { href: '/cuenta/seguridad', label: 'Mi seguridad', icon: 'shield' }] },
  ]}>{children}</Shell>;
}
