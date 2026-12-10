import { requireRole } from '@/lib/session';
import { ensureTermsAccepted } from '@/modules/legal/gate';
import { Shell } from '@/components/Shell';
export default async function L({ children }: { children: React.ReactNode }) {
  const s = await requireRole('PATIENT');
  await ensureTermsAccepted(s.uid, s.role);
  return <Shell area="Paciente" name={s.name} nav={[['/paciente', 'Inicio'], ['/medicos', 'Buscar médicos'], ['/paciente/turnos', 'Mis turnos'], ['/paciente/documentos', 'Mis documentos'], ['/paciente/datos', 'Mis datos'], ['/paciente/privacidad', 'Privacidad y accesos'], ['/cuenta/seguridad', 'Seguridad']]}>{children}</Shell>;
}
