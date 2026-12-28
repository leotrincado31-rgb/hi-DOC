import { secretaryStaff } from '@/modules/staff/access';
import { Shell } from '@/components/Shell';

export default async function L({ children }: { children: React.ReactNode }) {
  const { session, doctor } = await secretaryStaff();
  return <Shell area="Secretaría" name={session.name} sub={`Agenda de ${doctor.user.firstName} ${doctor.user.lastName}`} nav={[
    { title: 'Principal', items: [{ href: '/secretaria/agenda', label: 'Agenda', icon: 'cal' }, { href: '/secretaria/pacientes', label: 'Pacientes', icon: 'users' }] },
    { title: 'Cuenta', items: [{ href: '/cuenta/seguridad', label: 'Seguridad', icon: 'shield' }] },
  ]}>{children}</Shell>;
}
