'use client';
import { useEffect, useRef, useState } from 'react';
import { buildDraft, type Draft } from '@/modules/ai/draft';
import { SECTION_LABEL, SECTIONS, type Extracted, type Reference } from '@/modules/ai/types';

type Sug = { id: string; kind: string; content: string; rationale: string | null; evidenceLevel: string | null; sourceRef: string | null; status: string };
export type AiInit = { enabled: boolean; engineLabel: string; active: boolean; audioConsent: boolean; transcript: string; suggestions: Sug[]; autoAnalyze?: boolean };
type Analysis = { engine: string; engineId: 'rules' | 'llm'; extracted: Extracted; references: Reference[]; safetyAlerts: string[]; answer?: string; limitations: string };

const KIND: Record<string, [string, string]> = {
  ALARM: ['Signos de alarma', 'bg-red-50 text-red-700'], ALLERGY: ['Alergias', 'bg-red-50 text-red-700'], INCONSISTENCY: ['Inconsistencias', 'bg-amber-50 text-amber-800'],
  QUESTION: ['Preguntas sugeridas', 'bg-brand-50 text-brand-800'], DIFFERENTIAL: ['Diagnósticos diferenciales a considerar', 'bg-slate-100 text-slate-700'],
  STUDY: ['Estudios a considerar', 'bg-slate-100 text-slate-700'], INTERACTION: ['Interacciones', 'bg-amber-50 text-amber-800'], REFERRAL: ['Derivación', 'bg-slate-100 text-slate-700'], INFO: ['Información', 'bg-slate-100 text-slate-700'],
};
const ORDER = ['ALARM', 'ALLERGY', 'INCONSISTENCY', 'INTERACTION', 'QUESTION', 'DIFFERENTIAL', 'STUDY', 'REFERRAL', 'INFO'];
const LIMIT = 4; // sugerencias visibles por grupo: evita saturar al médico durante la consulta
const ORIGIN_ES = { PATIENT: 'paciente', DOCUMENTED: 'documentado', PROFESSIONAL: 'profesional' } as const;

export function AiPanel({ encounterId, init, onApply }: { encounterId: string; init: AiInit; onApply: (d: Draft) => void }) {
  const base = `/api/ai/${encounterId}`;
  const [active, setActive] = useState(init.active), [audio, setAudio] = useState(init.audioConsent), [engine, setEngine] = useState(init.engineLabel);
  const [text, setText] = useState(init.transcript), [sugs, setSugs] = useState<Sug[]>(init.suggestions), [an, setAn] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [asking, setAsking] = useState('');
  const [confirming, setConfirming] = useState(false), [c1, setC1] = useState(false), [c2, setC2] = useState(false);
  const [rec, setRec] = useState(false), [firstIsDr, setFirstIsDr] = useState(true);
  const firstRef = useRef(true); firstRef.current = firstIsDr;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const recRef = useRef<{ stop: () => void } | null>(null), textRef = useRef(text);
  textRef.current = text;

  const call = async (path: string, body: unknown) => {
    const r = await fetch(`${base}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) { let m = await r.text(); try { m = JSON.parse(m).error ?? m; } catch {} throw new Error(m); }
    return r;
  };
  const guard = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : 'Error'); } finally { setBusy(false); } };
  const saved = useRef(init.transcript); // no reenviar lo que no cambió: otra pestaña o la videollamada pueden haberlo actualizado
  const saveText = async (t: string) => { if (t === saved.current) return; await call('transcript', { text: t }).then(() => { saved.current = t; }).catch(() => {}); };

  const analyze = (question?: string) => guard(async () => {
    await saveText(textRef.current);
    const r = await (await call('analyze', { question })).json(); setAn(r); setSugs(r.suggestions); setEngine(r.engine); if (question) setAsking('');
  });
  // Al volver de una videoconsulta transcripta se analiza una vez; el borrador sigue necesitando que el médico lo agregue y firme
  const auto = useRef(false);
  useEffect(() => { if (init.autoAnalyze && !auto.current) { auto.current = true; void analyze(); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!init.enabled) return (
    <aside className="card h-fit border-dashed"><p className="badge bg-slate-100 text-slate-600">HI DOC! AI</p><h3 className="mt-2 font-bold text-brand-900">Copiloto clínico · Premium</h3>
      <p className="mt-2 text-sm text-slate-600">Estructuración de la consulta, borrador de historia clínica, sugerencias contextualizadas y bibliografía. Disponible en el plan Premium.</p>
      <a href="/precios" className="btn-ghost mt-3 w-full">Ver planes</a></aside>);

  const activate = () => guard(async () => { const r = await (await call('activate', { patientConsent: true, audioConsent: c2 })).json(); setEngine(r.engine); setAudio(c2); setActive(true); setConfirming(false); });
  const deactivate = () => guard(async () => { stopRec(); await call('deactivate', {}); setActive(false); });
  const decide = async (id: string, status: string) => { setSugs((l) => l.map((s) => (s.id === id ? { ...s, status } : s))); await call('suggestion', { id, status }).catch(() => {}); };

  // Audio: segmentos independientes de 8 s (cada uno decodificable). Se envían al servidor y NO se almacenan.
  const startRec = async () => {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); let stop = false; setRec(true);
      const seg = () => {
        if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
        const mr = new MediaRecorder(stream); const chunks: Blob[] = [];
        mr.ondataavailable = (e) => chunks.push(e.data);
        mr.onstop = async () => {
          if (!chunks.length) return;
          const fd = new FormData(); fd.append('audio', new Blob(chunks, { type: mr.mimeType }), 'seg.webm');
          const r = await fetch(`${base}/transcribe`, { method: 'POST', body: fd });
          if (r.status === 501) { setErr('La transcripción de audio no está configurada en este servidor (ver docs/02-INTEGRACIONES.md). Podés escribir o pegar el texto de la consulta.'); stop = true; setRec(false); stream.getTracks().forEach((t) => t.stop()); return; }
          if (!r.ok && r.status !== 501) { try { setErr((await r.json()).error ?? 'Error de transcripción'); } catch { setErr('Error de transcripción'); } return; }
          if (r.ok) { const j = await r.json(); const t: string = j.segments?.length ? j.segments.map((g: { speaker: number; text: string }) => `${(g.speaker === 0) === firstRef.current ? 'Dr' : 'Paciente'}: ${g.text}`).join('\n') : j.text; if (t) { const nt = (textRef.current ? textRef.current + '\n' : '') + t; setText(nt); void saveText(nt); } }
        };
        mr.start(); setTimeout(() => { if (mr.state !== 'inactive') mr.stop(); if (!stop) seg(); }, 8000);
      };
      recRef.current = { stop: () => { stop = true; } }; seg();
    } catch { setErr('No pudimos acceder al micrófono.'); }
  };
  const stopRec = () => { recRef.current?.stop(); setRec(false); };

  if (!active) return (
    <aside className="card h-fit border-brand-500/40 bg-gradient-to-br from-brand-50 to-white"><p className="badge bg-brand-900 text-white">HI DOC! AI</p><h3 className="mt-2 font-bold text-brand-900">Copiloto clínico</h3>
      <p className="mt-1 text-sm text-slate-600">Desactivado. Sólo se activa cuando vos lo decidís y con el consentimiento informado del paciente.</p>
      {!confirming ? <button onClick={() => setConfirming(true)} className="btn-accent mt-3 w-full">ACTIVAR HI DOC! AI</button> : (
        <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-white p-3 text-sm">
          <p className="font-semibold text-brand-900">Consentimiento informado</p>
          <p className="text-xs text-slate-600">HI DOC! AI usará el texto de esta consulta y datos clínicos del paciente (edad, sexo, alergias, medicación; sin nombre ni documento) para sugerir preguntas, estudios y diagnósticos diferenciales. No decide, no receta ni modifica la historia clínica: todo lo revisás vos.</p>
          <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={c1} onChange={(e) => setC1(e.target.checked)} className="mt-0.5" /> El paciente fue informado y consiente el uso de HI DOC! AI como apoyo en esta consulta.</label>
          <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={c2} onChange={(e) => setC2(e.target.checked)} className="mt-0.5" /> (Opcional) Además consiente el procesamiento de audio para transcribir. El audio no se guarda.</label>
          {err && <p role="alert" className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{err}</p>}
          <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={() => setConfirming(false)}>Cancelar</button><button className="btn-accent flex-1" disabled={!c1 || busy} onClick={activate}>Activar</button></div></div>)}
      <p className="mt-3 text-[11px] text-slate-400">Motor disponible: {init.engineLabel}</p></aside>);

  const grouped = ORDER.map((k) => [k, sugs.filter((s) => s.kind === k && s.status !== 'REJECTED')] as const).filter(([, l]) => l.length);
  const ex = an?.extracted;
  return (
    <aside className="space-y-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1" aria-label="HI DOC! AI">
      <div className="card border-teal-500/40 p-4"><div className="flex items-center justify-between"><span className="badge bg-teal-500/10 text-teal-600">● HI DOC! AI activa</span><button onClick={deactivate} className="text-xs text-slate-500 underline">Desactivar</button></div>
        <p className="mt-1 text-[11px] text-slate-500">Motor: {engine}. Las sugerencias son apoyo a la decisión: no constituyen diagnóstico ni indicación.</p>
        <label className="label mt-3" htmlFor="ai-text">Texto de la consulta</label>
        <textarea id="ai-text" rows={6} className="input" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => saveText(text)}
          placeholder={'Paciente: Consulta por dolor torácico hace 2 días. Niega fiebre.\nDr: ...\nExamen físico: TA 140/90'} />
        <p className="mt-1 text-[11px] text-slate-400">Tip: usá “Paciente:”, “Dr:” y encabezados (“Motivo:”, “Antecedentes:”, “Examen físico:”, “Plan:”) para que se clasifique mejor.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn-primary flex-1" disabled={busy} onClick={() => analyze()}>{busy ? 'Analizando…' : 'Analizar consulta'}</button>
          {audio && <label className="flex w-full items-center gap-2 text-[11px] text-slate-500">Primer hablante detectado: <select className="rounded border border-slate-300 px-1" value={firstIsDr ? 'dr' : 'pt'} onChange={(e) => setFirstIsDr(e.target.value === 'dr')}><option value="dr">Médico</option><option value="pt">Paciente</option></select></label>}
          {audio && <button className={rec ? 'btn bg-red-600 text-white' : 'btn-ghost'} onClick={rec ? stopRec : startRec}>{rec ? '■ Detener audio' : '🎙 Dictar'}</button>}</div>
        {err && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{err}</p>}</div>

      {an?.safetyAlerts.length ? <div role="alert" className="card border-red-200 bg-red-50 p-3 text-sm text-red-800"><b>Alertas</b><ul className="mt-1 list-disc pl-5">{an.safetyAlerts.map((a) => <li key={a}>{a}</li>)}</ul></div> : null}
      {an?.answer && <div className="card p-3 text-sm"><p className="label">Respuesta del agente</p><p className="whitespace-pre-wrap">{an.answer}</p></div>}

      {grouped.map(([k, list]) => (
        <div key={k} className="card p-3"><p className={`badge ${KIND[k][1]}`}>{KIND[k][0]}</p>
          <ul className="mt-2 space-y-2">{(open[k] ? list : list.slice(0, LIMIT)).map((s) => (
            <li key={s.id} className={`rounded-lg border p-2 text-sm ${s.status === 'ACCEPTED' ? 'border-teal-500 bg-teal-500/5' : 'border-slate-200'}`}>
              <p>{s.content}</p>{s.rationale && <p className="text-[11px] text-slate-500">{s.rationale}</p>}
              {s.sourceRef && <p className="text-[11px] text-brand-700">Fuente: {s.sourceRef}{s.evidenceLevel ? ` · ${s.evidenceLevel}` : ''}</p>}
              <div className="mt-1 flex gap-3 text-xs"><button className="font-semibold text-teal-600" onClick={() => decide(s.id, s.status === 'ACCEPTED' ? 'PROPOSED' : 'ACCEPTED')}>{s.status === 'ACCEPTED' ? '✓ Aceptada' : 'Aceptar'}</button>
                <button className="text-slate-500" onClick={() => decide(s.id, 'REJECTED')}>Rechazar</button></div></li>))}</ul>
          {list.length > LIMIT && <button className="mt-2 text-xs font-semibold text-brand-600" onClick={() => setOpen((o) => ({ ...o, [k]: !o[k] }))}>{open[k] ? 'Ver menos' : `Ver ${list.length - LIMIT} más`}</button>}</div>))}

      {ex && <details className="card p-3 text-sm" open={init.autoAnalyze}><summary className="cursor-pointer font-semibold text-brand-900">Datos identificados en la consulta</summary>
        <div className="mt-2 space-y-2">{SECTIONS.filter((s) => ex[s].length).map((s) => <div key={s}><p className="label">{SECTION_LABEL[s]}</p><ul className="text-xs">{ex[s].map((i, n) => <li key={n}>{i.text} <span className="text-slate-400">({ORIGIN_ES[i.origin]})</span></li>)}</ul></div>)}
          {SECTIONS.every((s) => !ex[s].length) && <p className="text-xs text-slate-500">No se identificaron datos estructurables. {an?.engineId === 'rules' ? <>El motor sin IA sólo reconoce texto con encabezados (“Motivo:”, “Antecedentes:”…). Para armar el borrador desde una conversación hablada, conectá tu cuenta en <a className="font-semibold text-teal-600 underline" href="/doctor/ia">IA y audio</a>.</> : 'Completá la historia a mano.'}</p>}</div>
        <button className="btn-accent mt-3 w-full" disabled={SECTIONS.every((s) => !ex[s].length)} onClick={() => onApply(buildDraft(ex))}>Generar borrador de historia clínica</button>
        <p className="mt-1 text-[11px] text-slate-400">Se agrega al formulario sin guardar nada. Lo revisás, editás y firmás vos.</p></details>}

      {an && an.references.length > 0 && <div className="card p-3 text-xs"><p className="label">Bibliografía (PubMed)</p><ul className="space-y-1">{an.references.map((r) => (
        <li key={r.pmid}><a className="text-brand-700 underline" target="_blank" rel="noreferrer" href={r.url}>{r.title}</a> — {r.journal} {r.year}{r.pubTypes.length ? ` · ${r.pubTypes.join(', ')}` : ''} <span className="text-slate-400">(PMID {r.pmid})</span></li>))}</ul>
        <p className="mt-2 text-[11px] text-slate-400">Resultados de búsqueda en PubMed: existen, pero su relevancia para este caso no está garantizada ni graduada.</p></div>}
      {an && <p className="px-1 text-[11px] text-slate-400">{an.limitations}</p>}

      <div className="card p-3"><label className="label" htmlFor="ai-q">Preguntarle al agente</label>
        <div className="flex gap-2"><input id="ai-q" className="input" value={asking} onChange={(e) => setAsking(e.target.value)} placeholder="Ej: ¿qué descartar primero?" maxLength={500} /><button className="btn-ghost" disabled={busy || !asking.trim()} onClick={() => analyze(asking.trim())}>Enviar</button></div></div>
    </aside>
  );
}
