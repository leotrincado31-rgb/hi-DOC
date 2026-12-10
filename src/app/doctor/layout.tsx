import { currentDoctor } from '@/modules/clinical/access';
import { Shell } from '@/components/Shell';
export default async function L({ children }: { children: React.ReactNode }) {
  const { session } = await currentDoctor();
  return <Shell area="Profesional" name={session.name} nav={[['/doctor', 'Inicio'], ['/doctor/agenda', 'Agenda'], ['/doctor/pacientes', 'Pacientes'], ['/doctor/opiniones', 'Opiniones'], ['/doctor/ia', 'IA y audio'], ['/doctor/plan', 'Mi plan'], ['/doctor/perfil', 'Mi perfil y verificación'], ['/cuenta/seguridad', 'Seguridad']]}>{children}</Shell>;
}
