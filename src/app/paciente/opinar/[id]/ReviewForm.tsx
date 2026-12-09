'use client';
import { useState } from 'react';
import { Form } from '@/components/ui';
import { submitReview } from '@/modules/reviews/actions';
const Q: [string, string][] = [['qualityOfCare', 'Calidad de atención'], ['waitTime', 'Tiempo de espera (5 = muy corto)'], ['punctuality', 'Puntualidad'], ['treatment', 'Trato profesional'], ['facilities', 'Instalaciones'], ['timeDedicated', 'Tiempo dedicado a la consulta'], ['feeTransparency', 'Transparencia de honorarios']];
export function ReviewForm({ appointmentId }: { appointmentId: string }) {
  const [extra, setExtra] = useState(false);
  return (
    <Form action={submitReview} submit="Enviar opinión" className="card">
      <input type="hidden" name="appointmentId" value={appointmentId} />
      {Q.map(([n, l]) => <fieldset key={n} className="flex items-center justify-between gap-3"><legend className="sr-only">{l}</legend><span className="text-sm">{l}</span>
        <span className="flex gap-1">{[1, 2, 3, 4, 5].map((v) => <label key={v} className="cursor-pointer"><input type="radio" name={n} value={v} required className="peer sr-only" /><span className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-sm peer-checked:border-teal-500 peer-checked:bg-teal-500 peer-checked:text-white peer-focus-visible:ring-2">{v}</span></label>)}</span></fieldset>)}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="extraCharged" onChange={(e) => setExtra(e.target.checked)} /> Me cobraron un adicional</label>
      {extra && <select name="extraWasInformed" className="input" required defaultValue=""><option value="" disabled>¿Te lo informaron antes?</option><option value="yes">Sí, me informaron antes</option><option value="no">No, no me informaron</option></select>}
      <div><label className="label" htmlFor="comment">Comentario (opcional)</label><textarea id="comment" name="comment" rows={3} maxLength={600} className="input" placeholder="No incluyas datos personales ni información clínica." /></div>
    </Form>
  );
}
