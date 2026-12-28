'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Pending, Reply } from '@/modules/assistant/engine';

type Msg = { id: number; from: 'me' | 'bot'; text: string; r?: Reply; done?: string; error?: boolean };
const START = ['¿Qué turnos tengo hoy?', 'Turnos de la semana', 'Horarios libres mañana', '¿Qué podés hacer?'];

export function AssistantChat({ voice }: { voice: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]), [text, setText] = useState(''), [busy, setBusy] = useState(false), [rec, setRec] = useState(false), [err, setErr] = useState<string | null>(null);
  const pending = useRef<Pending | undefined>(undefined), n = useRef(0), end = useRef<HTMLDivElement>(null), mr = useRef<MediaRecorder | null>(null);
  useEffect(() => { if (msgs.length) end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [msgs, busy]);
  useEffect(() => () => { mr.current?.stream.getTracks().forEach((t) => t.stop()); }, []);
  const add = (m: Omit<Msg, 'id'>) => setMsgs((l) => [...l, { ...m, id: ++n.current }]);
  const post = async (path: string, body: unknown) => { const r = await fetch(`/api/assistant${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(await r.text()); return r.json(); };

  const ask = async (label: string, body: { text?: string; pending?: Pending }) => {
    if (busy) return; setBusy(true); setErr(null); add({ from: 'me', text: label });
    // Un pedido nuevo invalida las propuestas anteriores sin confirmar
    setMsgs((l) => l.map((m) => (m.r?.proposal && !m.done ? { ...m, done: 'Sin confirmar' } : m)));
    try { const r: Reply = await post('', body); pending.current = r.pending; add({ from: 'bot', text: r.reply, r }); }
    catch (e) { add({ from: 'bot', text: e instanceof Error ? e.message : 'Sin conexión', error: true }); } finally { setBusy(false); }
  };
  const send = (t: string) => { const v = t.trim(); if (!v) return; setText(''); void ask(v, { text: v, pending: pending.current }); };
  const mark = (id: number, done: string) => setMsgs((l) => l.map((m) => (m.id === id ? { ...m, done } : m)));
  const confirm = async (m: Msg) => {
    if (busy) return; setBusy(true); mark(m.id, 'Procesando…');
    try { const r = await post('/confirm', m.r!.proposal!.action); mark(m.id, r.ok ? 'Confirmado' : 'No se realizó'); add({ from: 'bot', text: r.reply, error: !r.ok }); }
    catch (e) { mark(m.id, 'Resultado sin confirmar'); add({ from: 'bot', text: `${e instanceof Error ? e.message : 'Sin conexión'}. Revisá la Agenda antes de repetir el pedido.`, error: true }); } finally { setBusy(false); pending.current = undefined; }
  };
  const dictate = async () => {
    if (rec) { mr.current?.stop(); return; }
    setErr(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true }); const m = new MediaRecorder(s), parts: Blob[] = []; mr.current = m; setRec(true);
      const limit = setTimeout(() => m.state !== 'inactive' && m.stop(), 30_000);
      m.ondataavailable = (e) => parts.push(e.data);
      m.onstop = async () => { clearTimeout(limit); setRec(false); s.getTracks().forEach((t) => t.stop()); setBusy(true);
        try { const fd = new FormData(); fd.append('audio', new Blob(parts, { type: m.mimeType }), 'voz.webm'); const r = await fetch('/api/assistant/transcribe', { method: 'POST', body: fd }); if (!r.ok) throw new Error(await r.text()); const { text: t } = await r.json(); if (t) setText(t); else setErr('No se escuchó nada. Probá de nuevo.'); }
        catch (e) { setErr(e instanceof Error ? e.message : 'Error de transcripción'); } finally { setBusy(false); } };
      m.start();
    } catch { setErr('No pudimos acceder al micrófono.'); }
  };

  return (
    <section className="card flex h-[calc(100dvh-230px)] min-h-[420px] max-w-3xl flex-col p-0">
      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite" data-testid="assistant-log">
        {!msgs.length && <div><p className="text-sm text-slate-600">Podés escribir como le hablarías a una secretaria. Por ejemplo: «Agendá a Paula el martes a las 10».</p>
          <div className="mt-3 flex flex-wrap gap-2">{START.map((t) => <button key={t} className="btn-ghost" onClick={() => send(t)}>{t}</button>)}</div></div>}
        {msgs.map((m) => <div key={m.id} className={m.from === 'me' ? 'flex justify-end' : ''}><div className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-sm sm:max-w-[80%] ${m.from === 'me' ? 'bg-brand-900 text-white' : m.error ? 'bg-red-50 text-red-700' : 'bg-mist'}`}>
          <p className="whitespace-pre-wrap">{m.text}</p>
          {!!m.r?.items?.length && <ul className="mt-2 space-y-1">{m.r.items.map((i, k) => <li key={k} className="rounded-lg bg-white px-3 py-2">{i.href ? <Link className="font-semibold text-brand-900 underline decoration-slate-300 underline-offset-2" href={i.href}>{i.title}</Link> : <b className="font-semibold">{i.title}</b>}{i.sub && <span className="block text-xs text-slate-500">{i.sub}</span>}</li>)}</ul>}
          {!!m.r?.choices?.length && <div className="mt-2 flex flex-wrap gap-2">{m.r.choices.map((c) => <button key={c.label} className="btn-ghost px-3 py-2" disabled={busy || m.id !== msgs[msgs.length - 1].id} onClick={() => ask(c.label, { pending: c.pending })}>{c.label}</button>)}</div>}
          {m.r?.proposal && <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3"><p className="whitespace-pre-wrap font-semibold text-brand-900">{m.r.proposal.summary}</p>{m.r.proposal.note && <p className="mt-1 text-xs text-slate-500">{m.r.proposal.note}</p>}
            {m.done ? <p className="mt-2 text-xs font-semibold text-slate-500">{m.done}</p> : <div className="mt-3 flex gap-2"><button className={m.r.proposal.danger ? 'btn bg-red-600 text-white' : 'btn-accent'} disabled={busy} onClick={() => confirm(m)}>{m.r.proposal.confirm}</button><button className="btn-ghost" disabled={busy} onClick={() => { mark(m.id, 'Descartado'); pending.current = undefined; }}>No hacer nada</button></div>}</div>}
        </div></div>)}
        {busy && <p className="text-xs text-slate-500">Un momento…</p>}<div ref={end} /></div>
      {err && <p role="alert" className="mx-4 mb-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{err}</p>}
      <form className="flex gap-2 border-t border-slate-200 p-3" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input className="input" aria-label="Pedido al asistente" placeholder={rec ? 'Escuchando…' : 'Escribí tu pedido'} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />
        {voice && <button type="button" onClick={dictate} disabled={busy} aria-pressed={rec} className={rec ? 'btn bg-red-600 text-white' : 'btn-ghost'}>{rec ? 'Terminar' : 'Dictar'}</button>}
        <button className="btn-primary" disabled={busy || !text.trim()}>Enviar</button></form>
    </section>);
}
