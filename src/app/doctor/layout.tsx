import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { ensureTermsAccepted } from '@/modules/legal/gate';
import { Shell } from '@/components/Shell';
export default async function L({ children }: { children: React.ReactNode }) {
  const { session, doctor } = await currentDoctor();
  await ensureTermsAccepted(session.uid, session.role);
  const invoices = await db.appointment.count({ where: { doctorId: doctor.id, invoiceStatus: 'REQUESTED' } });
  return <Shell area="Profesional" name={session.name} sub={doctor.subscription?.plan.name ?? 'Plan Free'} nav={[
    { title: 'Principal', items: [{ href: '/doctor', label: 'Inicio', icon: 'home' }, { href: '/doctor/agenda', label: 'Agenda', icon: 'cal' }, { href: '/doctor/pacientes', label: 'Pacientes', icon: 'users' }, { href: '/doctor/asistente', label: 'Asistente', icon: 'chat' }] },
    { title: 'Práctica', items: [{ href: '/doctor/facturas', label: 'Facturas', icon: 'doc', badge: invoices }, { href: '/doctor/opiniones', label: 'Opiniones', icon: 'star' }, { href: '/doctor/mercadopago', label: 'Mercado Pago', icon: 'card' }, { href: '/doctor/ia', label: 'IA y audio', icon: 'spark' }] },
    { title: 'Cuenta', items: [{ href: '/doctor/equipo', label: 'Secretaría', icon: 'users' }, { href: '/doctor/plan', label: 'Mi plan', icon: 'card' }, { href: '/doctor/perfil', label: 'Perfil y verificación', icon: 'check' }, { href: '/cuenta/seguridad', label: 'Seguridad', icon: 'shield' }] },
  ]}>{children}</Shell>;
}
