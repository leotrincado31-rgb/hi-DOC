'use client';
import { Form } from './ui';
import { generateDocument } from '@/modules/documents/actions';
export function DocGenerator({ patientId }: { patientId: string }) {
  return (
    <Form action={generateDocument} submit="Emitir documento">
      <input type="hidden" name="patientId" value={patientId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label" htmlFor="gtype">Tipo</label><select id="gtype" name="type" className="input"><option value="CERTIFICATE">Certificado médico</option><option value="REST_CERTIFICATE">Certificado de reposo</option><option value="ATTENDANCE">Constancia de atención</option><option value="STUDY_ORDER">Solicitud de estudios</option><option value="REFERRAL">Derivación</option><option value="REPORT">Informe médico</option><option value="PRESCRIPTION">Receta / indicaciones</option></select></div>
        <div><label className="label" htmlFor="days">Días de reposo</label><input id="days" name="days" type="number" min="1" className="input" /></div>
        <div><label className="label" htmlFor="referTo">Derivar a</label><input id="referTo" name="referTo" className="input" /></div></div>
      <div><label className="label" htmlFor="diagnosis">Diagnóstico (si corresponde)</label><input id="diagnosis" name="diagnosis" className="input" /></div>
      <div><label className="label" htmlFor="gtext">Contenido</label><textarea id="gtext" name="text" rows={4} className="input" required /></div>
    </Form>
  );
}
