'use client';
import { useState } from 'react';
import { SUMMARY_LABEL, SUMMARY_SECTIONS, type Summary, type SummaryPeriod } from '@/modules/ai/summary-types';

const PERIODS: [SummaryPeriod, string][] = [['last', 'Última consulta'], ['year', 'Último año'], ['all', 'Toda la historia']];

export function SummaryPanel({ patientId, enabled, engine, consented }: { patientId: string; enabled: boolean; engine: 'rules' | 'llm'; consented: boolean }) {
  const [period, setPeriod] = useState<SummaryPeriod>('year'), [s, setS] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [ok, setOk] = useState(false), [has, setHas] = useState(consented), [voted, setVoted] = useState(false);
  const needConsent = engine === 'llm' && !has;
  const post = (path: string, body: unknown) => fetch(`/api/ai/summary/${patientId}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const run = async () => {
    setBusy(true); setErr(null); setS(null); setVoted(false);
    try { const r = await post('', { period, ...(needConsent && ok ? { consent: true } : {}) }); if (r.status === 428) setHas(false); else if (engine === 'llm') setHas(true); if (!r.ok) throw new Error(await r.text()); setS(await r.json()); }
    catch (e) { setErr(e instanceof Error ? e.message : 'No se pudo crear el resumen'); } finally { setBusy(false); }
  };
  if (!enabled) return <section className="card mb-4 border-dashed text-sm"><b className="text-brand-900">Resumen de historia clínica</b><p className="mt-1 text-slate-600">Llegá a la consulta con la historia resumida. Disponible en el plan Premium. <a className="font-semibold text-teal-600 underline" href="/precios">Ver planes</a></p></section>;
  return (
    <section className="card mb-4 border-teal-500/40" aria-label="Resumen de historia clínica">
      <h2 className="font-bold text-brand-900">Resumen de historia clínica</h2>
      <p className="mt-1 text-xs text-slate-500">{engine === 'llm' ? 'Usa tu cuenta de IA. Se quitan nombre y documento, y las fechas se envían modificadas.' : 'Ordena lo ya registrado, sin IA generativa. Para una síntesis redactada, conectá tu cuenta en «IA y audio».'}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Período" className="flex flex-wrap gap-1">{PERIODS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={period === k} onClick={() => setPeriod(k)} className={`rounded-lg border px-3 py-2 text-sm font-medium ${period === k ? 'border-teal-600 bg-teal-500/10 text-teal-700' : 'border-slate-200 text-slate-600'}`}>{l}</button>)}</div>
        <button className="btn-accent" disabled={busy || (needConsent && !ok)} onClick={run}>{busy ? 'Resumiendo…' : 'Crear resumen'}</button></div>
      {needConsent && <label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={ok} onChange={(e) => setOk(e.target.checked)} />El paciente fue informado y acepta que use un servicio de IA externo para resumir su historia clínica. Queda registrado y puede retirarlo cuando quiera.</label>}
      {err && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{err}</p>}
      {s && <div className="mt-4 space-y-3 border-t border-slate-200 pt-4" aria-live="polite">
        {SUMMARY_SECTIONS.map((k) => <div key={k}><h3 className="label">{SUMMARY_LABEL[k]}</h3>{s.sections[k].length ? <ul className="list-disc space-y-1 pl-5 text-sm">{s.sections[k].map((t, i) => <li key={i}>{t}</li>)}</ul> : <p className="text-sm text-slate-500">Sin datos en este período.</p>}</div>)}
        {s.omittedRecords > 0 && <p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">La historia es muy extensa: quedaron afuera los {s.omittedRecords} registros más antiguos. Elegí un período más corto para un resumen completo.</p>}
        {s.discarded > 0 && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Se descartaron {s.discarded} frase(s) porque mencionaban fechas que no figuran en la historia.</p>}
        <p className="text-xs text-slate-500">Basado en {s.recordCount} registro(s). {s.engine === 'llm' ? 'Generado por IA: puede tener errores u omisiones. ' : ''}No es un diagnóstico, no se guarda y no reemplaza la lectura de la historia.</p>
        <div className="flex items-center gap-3 text-xs">{voted ? <span role="status">Gracias por tu opinión.</span> : <><span>¿Te sirvió?</span>{([[true, 'Sí'], [false, 'No']] as const).map(([v, l]) => <button key={l} className="btn-ghost px-3 py-1" onClick={() => { setVoted(true); void post('/feedback', { useful: v, engine: s.engine }); }}>{l}</button>)}</>}</div></div>}
    </section>);
}
