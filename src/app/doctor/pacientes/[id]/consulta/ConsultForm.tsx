'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveEncounter } from '@/modules/clinical/actions';
import { AiPanel, type AiInit } from '@/components/ai/AiPanel';
import type { Draft } from '@/modules/ai/draft';
import { DX_KINDS, DX_LABEL, type Dx, type DxKind } from '@/modules/clinical/diagnoses';
import { VITALS, bmi, parseVitals, type VitalKey } from '@/modules/clinical/vitals';

type TextKey = Exclude<keyof Draft, 'diagnoses'>;
type Fields = Record<TextKey, string> & { diagnoses: Dx[]; vitals: Partial<Record<VitalKey, string>> };
const BEFORE: [TextKey, string, number][] = [['reason', 'Motivo de consulta', 2], ['presentIllness', 'Enfermedad actual', 4], ['history', 'Antecedentes', 3]];
const AFTER: [TextKey, string, number][] = [['exam', 'Examen físico', 3], ['impression', 'Impresión diagnóstica', 3]];
const AUTOSAVE_MS = 2000;

export function ConsultForm({ encounterId, patientId, appointmentId, rev, initial, ai }: { encounterId: string; patientId: string; appointmentId: string | null; rev: number; initial: Fields; ai: AiInit }) {
  const router = useRouter();
  const [f, setF] = useState<Fields>(initial);
  const [status, setStatus] = useState<{ kind: 'idle' | 'dirty' | 'saving' | 'saved' | 'error'; text?: string }>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const data = useRef({ f: initial, usedAi: false, version: 0, saved: 0, rev, done: false });
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [usedAi, setUsedAi] = useState(false);

  /** Los guardados van en fila: cada uno usa la revisión que devolvió el anterior. */
  const save = useCallback((intent: 'auto' | 'leave' | 'draft' | 'sign') => {
    const next = queue.current.then(async () => {
      const d = data.current;
      if (d.done || ((intent === 'auto' || intent === 'leave') && d.saved === d.version)) return false;
      const version = d.version; setStatus({ kind: 'saving' });
      try {
        const r = await saveEncounter({ encounterId, rev: d.rev, usedAi: d.usedAi, ...d.f }, intent);
        if (!r.ok) { setStatus({ kind: 'error', text: r.error }); return false; }
        d.rev = r.rev; d.saved = version; if (intent === 'sign') d.done = true;
        setStatus({ kind: d.version === version ? 'saved' : 'dirty', text: r.warning });
        return true;
      } catch { setStatus({ kind: 'error', text: 'No se pudo guardar. Revisá tu conexión.' }); return false; }
    });
    queue.current = next; return next;
  }, [encounterId]);

  const update = (change: (p: Fields) => Fields) => { data.current.f = change(data.current.f); data.current.version++; setF(data.current.f); setStatus({ kind: 'dirty' }); };
  useEffect(() => {
    if (status.kind !== 'dirty') return;
    const t = setTimeout(() => void save('auto'), AUTOSAVE_MS); return () => clearTimeout(t);
  }, [f, status.kind, save]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (data.current.saved !== data.current.version) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); void save('leave'); };
  }, [save]);

  // «Atrás» puede mostrar una copia en caché: al abrir se piden los datos actuales y, si no hay nada sin guardar, se adoptan
  useEffect(() => { router.refresh(); }, [router]);
  useEffect(() => {
    const d = data.current;
    if (rev > d.rev && d.version === d.saved) { d.rev = rev; d.f = initial; setF(initial); }
  }, [rev, initial]);

  const submit = async (intent: 'draft' | 'sign') => {
    setBusy(true);
    const ok = await save(intent);
    if (ok && intent === 'sign') router.push(`/doctor/pacientes/${patientId}?firmada=1${appointmentId ? `&turno=${appointmentId}` : ''}`);
    else setBusy(false);
  };

  // Aplicar borrador de IA: AGREGA al final de cada campo (no pisa lo escrito) y marca la consulta como asistida por IA
  const apply = (d: Draft) => {
    data.current.usedAi = true; setUsedAi(true);
    update((p) => {
      const out = { ...p };
      for (const [k] of [...BEFORE, ...AFTER, ['plan'] as [TextKey]]) if (d[k]) out[k] = [p[k], d[k]].filter(Boolean).join('\n');
      const have = new Set(p.diagnoses.map((x) => x.label.trim().toLowerCase()));
      // Lo que propone la IA son diagnósticos diferenciales: el profesional decide si confirma alguno
      out.diagnoses = [...p.diagnoses, ...d.diagnoses.split('\n').map((l) => l.trim()).filter((l) => l && !have.has(l.toLowerCase())).map((label): Dx => ({ label: label.slice(0, 200), kind: 'DIFERENCIAL' }))].slice(0, 20);
      return out;
    });
  };

  const area = ([k, l, rows]: [TextKey, string, number]) => <div key={k}><label className="label" htmlFor={k}>{l}</label><textarea id={k} rows={rows} className="input" value={f[k]} onChange={(e) => update((p) => ({ ...p, [k]: e.target.value }))} /></div>;
  const setDx = (i: number, change: Partial<Dx>) => update((p) => ({ ...p, diagnoses: p.diagnoses.map((d, j) => (j === i ? { ...d, ...change } : d)) }));
  const index = bmi(parseVitals(f.vitals).values);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_390px]">
      <form className="card space-y-4" onSubmit={(e) => { e.preventDefault(); void submit((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'sign' ? 'sign' : 'draft'); }}>
        {BEFORE.map(area)}
        <fieldset><legend className="label">Signos vitales</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{VITALS.map((v) => <label key={v.key} className="text-xs text-slate-500">{v.label} ({v.unit})
            <input inputMode="decimal" className="input mt-0.5" value={f.vitals[v.key] ?? ''} onChange={(e) => update((p) => ({ ...p, vitals: { ...p.vitals, [v.key]: e.target.value } }))} /></label>)}</div>
          {index && <p className="mt-1 text-xs text-slate-500">IMC: <b>{String(index).replace('.', ',')}</b></p>}</fieldset>
        {AFTER.map(area)}
        <fieldset><legend className="label">Diagnósticos</legend>
          <div className="space-y-2">{f.diagnoses.map((d, i) => <div key={i} className="flex flex-wrap gap-2">
            <input aria-label={`Diagnóstico ${i + 1}`} className="input min-w-[180px] flex-1" maxLength={200} value={d.label} onChange={(e) => setDx(i, { label: e.target.value })} />
            <select aria-label={`Tipo del diagnóstico ${i + 1}`} className="input !w-auto" value={d.kind} onChange={(e) => setDx(i, { kind: e.target.value as DxKind })}>{DX_KINDS.map((k) => <option key={k} value={k}>{DX_LABEL[k]}</option>)}</select>
            <button type="button" className="px-2 text-sm text-red-600" aria-label={`Quitar diagnóstico ${i + 1}`} onClick={() => update((p) => ({ ...p, diagnoses: p.diagnoses.filter((_, j) => j !== i) }))}>Quitar</button></div>)}</div>
          {f.diagnoses.length < 20 && <button type="button" className="btn-ghost mt-2 !py-1.5" onClick={() => update((p) => ({ ...p, diagnoses: [...p.diagnoses, { label: '', kind: 'PRESUNTIVO' }] }))}>+ Agregar diagnóstico</button>}</fieldset>
        {area(['plan', 'Tratamiento, recomendaciones y seguimiento', 3])}
        {usedAi && <p className="rounded-xl bg-brand-50 p-2 text-xs text-brand-800">Este borrador incluye contenido propuesto por HI DOC! AI. Revisalo y corregilo antes de firmar: la responsabilidad clínica es tuya.</p>}
        {status.kind === 'error' && <p role="alert" className="rounded-xl bg-red-50 p-2 text-sm text-red-700">{status.text}</p>}
        <p role="status" className="text-xs text-slate-500">{{ idle: '', dirty: 'Cambios sin guardar…', saving: 'Guardando…', saved: 'Guardado', error: 'Sin guardar' }[status.kind]}{status.kind !== 'error' && status.text ? ` · ${status.text}` : ''}</p>
        <div className="flex gap-2"><button value="draft" className="btn-ghost flex-1" disabled={busy}>Guardar borrador</button><button value="sign" className="btn-primary flex-1" disabled={busy}>Firmar y guardar</button></div>
      </form>
      <AiPanel encounterId={encounterId} init={ai} onApply={apply} />
    </div>
  );
}
