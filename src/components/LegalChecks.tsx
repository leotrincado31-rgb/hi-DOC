import { DOCTOR_DECLARATIONS } from '@/modules/legal/documents';
const L = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener" className="font-semibold text-brand-600 underline">{children}</a>;
/** Casillas de aceptación expresa (cada una se registra aparte con versión, fecha e IP). */
export function LegalChecks({ kind }: { kind: 'PATIENT' | 'DOCTOR' }) {
  const row = 'flex items-start gap-2 text-xs text-slate-600';
  return kind === 'PATIENT' ? (<div className="space-y-2">
    <label className={row}><input type="checkbox" name="acceptTerms" className="mt-0.5" required /><span>Leí y acepto los <L href="/legal/terminos-paciente">Términos y Condiciones</L> y la <L href="/legal/privacidad">Política de Privacidad</L>.</span></label>
    <label className={row}><input type="checkbox" name="acceptHealth" className="mt-0.5" required /><span>Doy mi <b>consentimiento expreso e informado</b> para el tratamiento de mis <b>datos de salud</b> (datos sensibles, Ley 25.326), según el <L href="/legal/consentimiento-datos-salud">consentimiento</L>.</span></label></div>)
  : (<div className="space-y-2">
    <label className={row}><input type="checkbox" name="acceptContract" className="mt-0.5" required /><span>Leí y acepto el <L href="/legal/contrato-profesional">Contrato de uso para Profesionales</L> y la <L href="/legal/privacidad">Política de Privacidad</L>.</span></label>
    <fieldset className="space-y-2 rounded-xl bg-slate-50 p-3"><legend className="px-1 text-xs font-bold text-brand-900">Declaración jurada del profesional</legend>
      {DOCTOR_DECLARATIONS.map(([k, t]) => <label key={k} className={row}><input type="checkbox" name={`decl_${k}`} className="mt-0.5" required /><span>{t}</span></label>)}</fieldset></div>);
}
