'use client';
import { useActionState, startTransition } from 'react';
import { saveEncounter } from '@/modules/clinical/actions';
const F = ({ n, l, rows = 3 }: { n: string; l: string; rows?: number }) => <div><label className="label" htmlFor={n}>{l}</label><textarea id={n} name={n} rows={rows} className="input" /></div>;
export function ConsultForm({ patientId, appointmentId }: { patientId: string; appointmentId?: string }) {
  const [st, run, pending] = useActionState(saveEncounter, undefined);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <form className="card space-y-4" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => run(fd)); }}><input type="hidden" name="patientId" value={patientId} /><input type="hidden" name="appointmentId" value={appointmentId ?? ''} />
        <F n="reason" l="Motivo de consulta" rows={2} /><F n="presentIllness" l="Enfermedad actual" rows={4} /><F n="history" l="Antecedentes" /><F n="exam" l="Examen físico" /><F n="impression" l="Impresión diagnóstica" />
        <div><label className="label" htmlFor="diagnoses">Diagnósticos (uno por línea)</label><textarea id="diagnoses" name="diagnoses" rows={2} className="input" /></div>
        <F n="plan" l="Tratamiento, recomendaciones y seguimiento" />
        {st?.error && <p role="alert" className="rounded-xl bg-red-50 p-2 text-sm text-red-700">{st.error}</p>}
        <div className="flex gap-2"><button name="intent" value="draft" className="btn-ghost flex-1" disabled={pending}>Guardar borrador</button><button name="intent" value="sign" className="btn-primary flex-1" disabled={pending}>Firmar y guardar</button></div></form>
      <aside className="card h-fit border-dashed"><p className="badge bg-slate-100 text-slate-600">HI DOC! AI</p><h3 className="mt-2 font-bold text-brand-900">Panel del copiloto</h3>
        <button disabled className="btn-accent mt-3 w-full">ACTIVAR HI DOC! AI</button>
        <p className="mt-3 text-xs text-slate-500">Disponible en la Etapa 4. Requerirá plan Premium, activación manual y consentimiento explícito del paciente. Nunca prescribe ni modifica la historia clínica sin tu autorización.</p></aside></div>
  );
}
