import { currentDoctor } from '@/modules/clinical/access';
import { ensureTermsAccepted } from '@/modules/legal/gate';
import { Shell } from '@/components/Shell';
export default async function L({ children }: { children: React.ReactNode }) {
  const { session } = await currentDoctor();
  await ensureTermsAccepted(session.uid, session.role);
  return <Shell area="Profesional" name={session.name} nav={[['/doctor', 'Inicio'], ['/doctor/agenda', 'Agenda'], ['/doctor/pacientes', 'Pacientes'], ['/doctor/opiniones', 'Opiniones'], ['/doctor/facturas', 'Facturas'], ['/doctor/ia', 'IA y audio'], ['/doctor/plan', 'Mi plan'], ['/doctor/perfil', 'Mi perfil y verificación'], ['/cuenta/seguridad', 'Seguridad']]}>{children}</Shell>;
}
