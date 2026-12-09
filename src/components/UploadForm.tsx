'use client';
import { Form } from './ui';
import { uploadDocument } from '@/modules/clinical/actions';
export function UploadForm({ patientId }: { patientId?: string }) {
  return (
    <Form action={uploadDocument} submit="Subir documento">
      {patientId && <input type="hidden" name="patientId" value={patientId} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="title">Título</label><input id="title" name="title" className="input" placeholder="Ej: Hemograma marzo" /></div>
        <div><label className="label" htmlFor="category">Tipo</label><select id="category" name="category" className="input"><option value="LAB">Laboratorio</option><option value="IMAGING">Imágenes</option><option value="REPORT">Informe</option><option value="PRESCRIPTION">Receta</option><option value="CERTIFICATE">Certificado</option><option value="PHOTO">Foto clínica</option><option value="OTHER">Otro</option></select></div></div>
      {/* capture="environment": en celulares abre la cámara trasera para escanear documentos */}
      <div><label className="label" htmlFor="file">Archivo o foto</label><input id="file" name="file" type="file" accept="application/pdf,image/*" capture="environment" className="input" required /></div>
    </Form>
  );
}
