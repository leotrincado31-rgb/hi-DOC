'use client';
import { useActionState, useState, startTransition } from 'react';
import { saveEncounter } from '@/modules/clinical/actions';
import { AiPanel, type AiInit } from '@/components/ai/AiPanel';
import type { Draft } from '@/modules/ai/draft';

type Fields = Draft;
const LABELS: [keyof Fields, string, number][] = [['reason', 'Motivo de consulta', 2], ['presentIllness', 'Enfermedad actual', 4], ['history', 'Antecedentes', 3], ['exam', 'Examen físico', 3], ['impression', 'Impresión diagnóstica', 3]];

export function ConsultForm({ encounterId, initial, ai }: { encounterId: string; initial: Fields; ai: AiInit }) {
  const [st, run, pending] = useActionState(saveEncounter, undefined);
  const [f, setF] = useState<Fields>(initial);
  const [usedAi, setUsedAi] = useState(false);
  const set = (k: keyof Fields, v: string) => setF((p) => ({ ...p, [k]: v }));
  // Aplicar borrador de IA: AGREGA al final de cada campo (no pisa lo escrito) y marca la consulta como asistida por IA
  const apply = (d: Draft) => { setF((p) => Object.fromEntries((Object.keys(p) as (keyof Fields)[]).map((k) => [k, d[k] ? [p[k], d[k]].filter(Boolean).join(p[k] ? '\n' : '') : p[k]])) as Fields); setUsedAi(true); };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_390px]">
      <form className="card space-y-4" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => run(fd)); }}>
        <input type="hidden" name="encounterId" value={encounterId} /><input type="hidden" name="usedAi" value={usedAi ? '1' : '0'} />
        {LABELS.map(([k, l, rows]) => <div key={k}><label className="label" htmlFor={k}>{l}</label><textarea id={k} name={k} rows={rows} className="input" value={f[k]} onChange={(e) => set(k, e.target.value)} /></div>)}
        <div><label className="label" htmlFor="diagnoses">Diagnósticos (uno por línea)</label><textarea id="diagnoses" name="diagnoses" rows={2} className="input" value={f.diagnoses} onChange={(e) => set('diagnoses', e.target.value)} /></div>
        <div><label className="label" htmlFor="plan">Tratamiento, recomendaciones y seguimiento</label><textarea id="plan" name="plan" rows={3} className="input" value={f.plan} onChange={(e) => set('plan', e.target.value)} /></div>
        {usedAi && <p className="rounded-xl bg-brand-50 p-2 text-xs text-brand-800">Este borrador incluye contenido propuesto por HI DOC! AI. Revisalo y corregilo antes de firmar: la responsabilidad clínica es tuya.</p>}
        {st?.error && <p role="alert" className="rounded-xl bg-red-50 p-2 text-sm text-red-700">{st.error}</p>}
        {st?.ok && <p role="status" className="rounded-xl bg-emerald-50 p-2 text-sm text-emerald-700">{st.ok}</p>}
        <div className="flex gap-2"><button name="intent" value="draft" className="btn-ghost flex-1" disabled={pending}>Guardar borrador</button><button name="intent" value="sign" className="btn-primary flex-1" disabled={pending}>Firmar y guardar</button></div></form>
      <AiPanel encounterId={encounterId} init={ai} onApply={apply} />
    </div>
  );
}
