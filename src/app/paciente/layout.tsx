import { requireRole } from '@/lib/session';
import { ensureTermsAccepted } from '@/modules/legal/gate';
import { Shell } from '@/components/Shell';
export default async function L({ children }: { children: React.ReactNode }) {
  const s = await requireRole('PATIENT');
  await ensureTermsAccepted(s.uid, s.role);
  return <Shell area="Paciente" name={s.name} sub="Paciente" nav={[
    { title: 'Principal', items: [{ href: '/paciente', label: 'Inicio', icon: 'home' }, { href: '/medicos', label: 'Buscar médicos', icon: 'search' }, { href: '/paciente/turnos', label: 'Mis turnos', icon: 'cal' }] },
    { title: 'Mi salud', items: [{ href: '/paciente/documentos', label: 'Mis documentos', icon: 'folder' }, { href: '/paciente/privacidad', label: 'Privacidad y accesos', icon: 'lock' }] },
    { title: 'Cuenta', items: [{ href: '/paciente/datos', label: 'Mis datos', icon: 'users' }, { href: '/cuenta/seguridad', label: 'Seguridad', icon: 'shield' }] },
  ]}>{children}</Shell>;
}
