'use client';
import { MAX_UPLOAD_MB, TOO_BIG } from '@/lib/upload-limit';
import { useCallback, useEffect, useRef, useState } from 'react';

type Role = 'DOCTOR' | 'PATIENT';
type Msg = { seq: number; from: Role; body: string; at: string };
type Phase = 'init' | 'consent' | 'waiting' | 'live' | 'ended';
type Sig = { seq: number; kind: 'hello' | 'offer' | 'answer' | 'ice'; payload: string };
type State = { waiting: boolean; admitted: boolean; ended: boolean; patientJoined: boolean; inWindow: boolean; startedAt: string | null; iceServers: RTCIceServer[]; signals: Sig[]; messages: Msg[]; ai: AiStatus };
type AiStatus = 'NONE' | 'REQUESTED' | 'GRANTED' | 'DENIED' | 'REVOKED';
const SEG_MS = 10_000, SILENCE = 0.012; // tramos independientes; por debajo de ese volumen no se envía (ahorra costo y evita texto inventado)

const rid = () => Math.random().toString(36).slice(2, 10);
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function CallRoom({ appointmentId, role, peerName, hcHref, reviewHref, aiEnabled = false }: { appointmentId: string; role: Role; peerName: string; hcHref?: string; reviewHref?: string; aiEnabled?: boolean }) {
  const base = `/api/call/${appointmentId}`;
  const [phase, setPhase] = useState<Phase>('init');
  const [err, setErr] = useState<string | null>(null);
  const [conn, setConn] = useState<string>('new');
  const [waitingPatient, setWaitingPatient] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [mic, setMic] = useState(true), [cam, setCam] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [consent, setConsent] = useState(false);
  const [duration, setDuration] = useState<number | null>(null);

  const [ai, setAi] = useState<AiStatus>('NONE'), [aiErr, setAiErr] = useState<string | null>(null), [aiBusy, setAiBusy] = useState(false);

  const local = useRef<HTMLVideoElement>(null), remote = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null), pc = useRef<RTCPeerConnection | null>(null);
  const cursors = useRef({ sig: 0, chat: 0 }), ice = useRef<RTCIceServer[]>([]);
  const session = useRef(rid()), offerId = useRef<string>(''), pendingIce = useRef<RTCIceCandidateInit[]>([]);
  const pendingHello = useRef<string | null>(null), mediaReady = useRef(false), joined = useRef(false);
  const startedAt = useRef<string | null>(null), stopped = useRef(false), phaseRef = useRef<Phase>('init');
  const setP = (p: Phase) => { phaseRef.current = p; setPhase(p); };

  const post = useCallback(async (path: string, body?: unknown) => {
    const r = await fetch(`${base}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
    return r;
  }, [base]);
  const signal = useCallback((kind: Sig['kind'], data: object) => post('signal', { kind, payload: JSON.stringify({ s: session.current, ...data }) }), [post]);

  const getMedia = useCallback(async () => {
    if (mediaReady.current) return true;
    try {
      let s: MediaStream;
      try { s = await navigator.mediaDevices.getUserMedia({ audio: true, video: { width: 1280, height: 720 } }); }
      catch { s = await navigator.mediaDevices.getUserMedia({ audio: true }); setCam(false); }
      stream.current = s; mediaReady.current = true;
      if (local.current) local.current.srcObject = s;
      return true;
    } catch { setErr('No pudimos acceder a tu micrófono/cámara. Revisá los permisos del navegador y recargá.'); return false; }
  }, []);

  const newPeer = useCallback(() => {
    pc.current?.close();
    const p = new RTCPeerConnection({ iceServers: ice.current });
    stream.current?.getTracks().forEach((t) => p.addTrack(t, stream.current!));
    p.ontrack = (e) => { if (remote.current) remote.current.srcObject = e.streams[0]; };
    p.onicecandidate = (e) => { if (e.candidate) void signal('ice', { o: offerId.current, c: e.candidate.toJSON() }); };
    p.onconnectionstatechange = () => setConn(p.connectionState);
    pc.current = p; pendingIce.current = [];
    return p;
  }, [signal]);

  const flushIce = async () => { const p = pc.current; if (!p?.remoteDescription) return; for (const c of pendingIce.current.splice(0)) await p.addIceCandidate(c).catch(() => {}); };

  const doctorOffer = useCallback(async (patientSession: string) => {
    const p = newPeer(); offerId.current = rid();
    const o = await p.createOffer(); await p.setLocalDescription(o);
    await post('signal', { kind: 'offer', payload: JSON.stringify({ s: session.current, to: patientSession, o: offerId.current, sdp: o }) });
  }, [newPeer, post]);

  const handleSignals = useCallback(async (list: Sig[]) => {
    for (const sg of list) {
      cursors.current.sig = Math.max(cursors.current.sig, sg.seq);
      const d = JSON.parse(sg.payload);
      if (role === 'DOCTOR') {
        if (sg.kind === 'hello') pendingHello.current = d.s;
        else if (sg.kind === 'answer' && d.to === session.current && d.o === offerId.current && pc.current) { await pc.current.setRemoteDescription(d.sdp).catch(() => {}); await flushIce(); }
        else if (sg.kind === 'ice' && d.o === offerId.current) { if (pc.current?.remoteDescription) await pc.current.addIceCandidate(d.c).catch(() => {}); else pendingIce.current.push(d.c); }
      } else {
        if (sg.kind === 'offer' && d.to === session.current) {
          const p = newPeer(); offerId.current = d.o;
          await p.setRemoteDescription(d.sdp); await flushIce();
          const a = await p.createAnswer(); await p.setLocalDescription(a);
          await post('signal', { kind: 'answer', payload: JSON.stringify({ s: session.current, to: d.s, o: d.o, sdp: a }) });
        } else if (sg.kind === 'ice' && d.o === offerId.current) { if (pc.current?.remoteDescription) await pc.current.addIceCandidate(d.c).catch(() => {}); else pendingIce.current.push(d.c); }
      }
    }
    if (role === 'DOCTOR' && pendingHello.current && mediaReady.current) { const h = pendingHello.current; pendingHello.current = null; await doctorOffer(h); }
  }, [role, newPeer, post, doctorOffer]);

  const cleanup = useCallback(() => { stopped.current = true; pc.current?.close(); stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  const poll = useCallback(async () => {
    if (stopped.current) return;
    try {
      const r = await fetch(`${base}/state?sig=${cursors.current.sig}&chat=${cursors.current.chat}`, { cache: 'no-store' });
      if (r.ok) {
        const s: State = await r.json();
        ice.current = s.iceServers; startedAt.current = s.startedAt; setWaitingPatient(s.waiting); setAi(s.ai);
        if (s.messages.length) { cursors.current.chat = s.messages[s.messages.length - 1].seq; setMsgs((m) => [...m, ...s.messages]); }
        if (s.ended) { cleanup(); setP('ended'); return; }
        if (s.admitted && phaseRef.current !== 'live') {
          if (await getMedia()) { setP('live'); if (role === 'PATIENT') await signal('hello', {}); }
        }
        if (s.signals.length || pendingHello.current) await handleSignals(s.signals);
      }
    } catch { /* red inestable: reintenta */ }
    setTimeout(poll, 1000);
  }, [base, cleanup, getMedia, handleSignals, role, signal]);

  // Arranque
  useEffect(() => {
    (async () => {
      if (role === 'PATIENT') {
        const r = await post('join', {});
        if (r.status === 428) { setP('consent'); return; }
        if (!r.ok) { setErr(await r.text()); return; }
        joined.current = true; setP('waiting');
      } else setP('waiting');
      void poll();
    })();
    return () => { stopped.current = true; cleanup(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== 'live') return;
    const t = setInterval(() => { if (startedAt.current) setElapsed(Math.round((Date.now() - new Date(startedAt.current).getTime()) / 1000)); }, 1000);
    return () => clearInterval(t);
  }, [phase]);

  const aiAction = async (action: 'request' | 'grant' | 'deny' | 'revoke') => {
    setAiBusy(true); setAiErr(null);
    try { const r = await post('ai', { action }); if (r.ok) setAi({ request: 'REQUESTED', grant: 'GRANTED', deny: 'DENIED', revoke: 'REVOKED' }[action] as AiStatus); else setAiErr(await r.text()); }
    catch { setAiErr('Sin conexión. Probá de nuevo.'); } finally { setAiBusy(false); }
  };

  // Transcripción: graba por separado la voz del médico y la del paciente, en tramos que se envían y se descartan. Sólo con permiso vigente.
  const transcribing = role === 'DOCTOR' && phase === 'live' && ai === 'GRANTED' && conn === 'connected';
  useEffect(() => {
    if (!transcribing) return;
    let stop = false; let queue = Promise.resolve(); const ctx = new AudioContext(); void ctx.resume(); const recs = new Set<MediaRecorder>(); let timer: ReturnType<typeof setTimeout>;
    const send = (blob: Blob, speaker: Role) => { queue = queue.then(async () => {
      const fd = new FormData(); fd.append('audio', blob, 'seg.webm'); fd.append('speaker', speaker);
      const r = await fetch(`${base}/transcribe`, { method: 'POST', body: fd }).catch(() => null);
      if (!r) setAiErr('Se perdió un tramo de la transcripción por la conexión.'); else if (!r.ok) setAiErr(await r.text()); else setAiErr(null);
    }); };
    const taps = ([['DOCTOR', stream.current], ['PATIENT', remote.current?.srcObject as MediaStream | null]] as const).flatMap(([who, s]) => {
      const t = s?.getAudioTracks(); if (!t?.length) return [];
      const only = new MediaStream(t); const an = ctx.createAnalyser(); an.fftSize = 2048; ctx.createMediaStreamSource(only).connect(an); return [{ who, only, an, peak: 0 }];
    });
    const meter = setInterval(() => { for (const t of taps) { const b = new Float32Array(t.an.fftSize); t.an.getFloatTimeDomainData(b); t.peak = Math.max(t.peak, Math.sqrt(b.reduce((n, v) => n + v * v, 0) / b.length)); } }, 150);
    const segment = () => {
      const now = taps.map((t) => { const mr = new MediaRecorder(t.only); const parts: Blob[] = []; t.peak = 0; recs.add(mr);
        mr.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
        mr.onstop = () => { recs.delete(mr); if (parts.length && t.peak > SILENCE) send(new Blob(parts, { type: mr.mimeType }), t.who); };
        mr.start(); return mr; });
      timer = setTimeout(() => { now.forEach((m) => m.state !== 'inactive' && m.stop()); if (!stop) setTimeout(() => { if (!stop) segment(); }, 0); }, SEG_MS);
    };
    segment();
    return () => { stop = true; clearTimeout(timer); clearInterval(meter); recs.forEach((m) => m.state !== 'inactive' && m.stop()); setTimeout(() => void ctx.close(), 500); };
  }, [transcribing, base]);

  const acceptConsent = async () => {
    const r = await post('join', { consent: true });
    if (!r.ok) { setErr(await r.text()); return; }
    setP('waiting'); void poll();
  };
  const admit = async () => {
    const r = await post('admit'); if (!r.ok) { setErr(await r.text()); return; }
    setErr(null); await getMedia(); setP('live');
  };
  const end = async () => {
    if (!confirm('¿Finalizar la consulta para ambos?')) return;
    const r = await post('end'); if (r.ok) { setDuration((await r.json()).durationSec); cleanup(); setP('ended'); }
  };
  const toggle = (kind: 'audio' | 'video') => {
    const tr = kind === 'audio' ? stream.current?.getAudioTracks() : stream.current?.getVideoTracks();
    tr?.forEach((t) => { t.enabled = !t.enabled; });
    if (kind === 'audio') setMic((v) => !v); else setCam((v) => !v);
  };
  const [text, setText] = useState('');
  const send = async (e: React.FormEvent) => { e.preventDefault(); const b = text.trim(); if (!b) return; setText(''); await post('chat', { body: b }); };
  const sendFile = async (f: File | undefined) => {
    if (!f) return; if (f.size > MAX_UPLOAD_MB * 1024 * 1024) { setErr(TOO_BIG); return; } const fd = new FormData(); fd.append('file', f);
    const r = await fetch(`${base}/file`, { method: 'POST', body: fd }); if (!r.ok) setErr(await r.text());
  };
  const renderBody = (b: string) => { const m = b.match(/^📎 \[\[doc:(\w+)\]\] (.*)$/); return m ? <a className="underline" target="_blank" href={`/api/documents/${m[1]}`}>📎 {m[2]}</a> : b; };

  if (phase === 'ended') return (
    <div className="card mx-auto max-w-md text-center"><h1 className="text-xl font-bold text-brand-900">Consulta finalizada</h1>
      {duration != null && <p className="mt-1 text-sm text-slate-500">Duración: {mmss(duration)}</p>}
      <p className="mt-3 text-sm text-slate-600">{role === 'DOCTOR' ? 'Podés completar la historia clínica de esta consulta.' : 'Gracias por usar HI DOC!. Tu consulta quedó registrada.'}</p>
      <div className="mt-4 flex justify-center gap-2">{role === 'DOCTOR' && hcHref && <a className="btn-primary" href={hcHref}>Completar historia clínica</a>}{role === 'PATIENT' && reviewHref && <a className="btn-accent" href={reviewHref}>Opinar sobre la atención</a>}</div></div>);

  if (phase === 'consent') return (
    <div className="card mx-auto max-w-md"><h1 className="text-xl font-bold text-brand-900">Antes de ingresar</h1>
      <p className="mt-2 text-sm text-slate-600">Vas a tener una videoconsulta con <b>{peerName}</b>. La conexión es privada, entre vos y el profesional. <b>La videollamada no se graba.</b> Si el profesional quisiera transcribirla con IA, te lo va a pedir antes y podés decir que no.</p>
      <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" /> Acepto realizar esta consulta por telemedicina y comprendo sus alcances y limitaciones (no apta para urgencias).</label>
      {err && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-2 text-sm text-red-700">{err}</p>}
      <button className="btn-primary mt-4 w-full" disabled={!consent} onClick={acceptConsent}>Entrar a la sala de espera</button></div>);

  if (phase === 'init') return <p className="text-center text-sm text-slate-500">Conectando…</p>;

  const live = phase === 'live';
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="space-y-3">
        {err && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
        <div className="relative aspect-video overflow-hidden rounded-xl2 bg-brand-900">
          <video ref={remote} autoPlay playsInline data-testid="remote" className="h-full w-full object-cover" />
          {!live && <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
            {role === 'PATIENT' ? <div><p className="text-lg font-bold">Sala de espera</p><p className="mt-1 text-sm text-white/80">{peerName} te admitirá en cuanto esté listo/a. No cierres esta ventana.</p></div>
              : <div><p className="text-lg font-bold">{waitingPatient ? `${peerName} está en la sala de espera` : 'Esperando al paciente…'}</p>
                <button disabled={!waitingPatient} onClick={admit} className="btn-accent mt-3">Admitir paciente</button></div>}</div>}
          {live && conn !== 'connected' && <div className="absolute inset-0 grid place-items-center bg-brand-900/70 text-sm text-white">{conn === 'failed' ? 'Se perdió la conexión. Recargá la página para reconectar.' : 'Estableciendo conexión segura…'}</div>}
          <video ref={local} autoPlay playsInline muted data-testid="local" className="absolute bottom-3 right-3 w-28 rounded-xl border-2 border-white/60 object-cover sm:w-40" />
          {live && <span className="absolute left-3 top-3 badge bg-black/50 text-white">● {mmss(elapsed)} · {ai === 'GRANTED' ? 'transcribiendo con IA' : 'sin grabación'}</span>}
        </div>
        {live && role === 'PATIENT' && ai === 'REQUESTED' && <div role="dialog" aria-label="Permiso para transcribir" className="card mb-16 border-teal-500/50 md:mb-0">
          <h2 className="font-bold text-brand-900">¿Permitís transcribir esta consulta?</h2>
          <p className="mt-1 text-sm text-slate-600">{peerName} quiere usar IA para pasar la conversación a texto y preparar un borrador de tu historia clínica, que va a revisar antes de guardar.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600"><li>El audio se envía a un servicio de transcripción externo y no se guarda en HI DOC!.</li><li>El texto se borra cuando el profesional firma la consulta.</li><li>Si decís que no, la consulta sigue igual. Podés retirar el permiso en cualquier momento de la llamada.</li><li>Si hay otra persona con vos, preguntale también a ella.</li></ul>
          <div className="mt-3 flex gap-2"><button className="btn-ghost flex-1" disabled={aiBusy} onClick={() => aiAction('deny')}>No, gracias</button><button className="btn-accent flex-1" disabled={aiBusy} onClick={() => aiAction('grant')}>Sí, permito</button></div></div>}
        {live && role === 'PATIENT' && ai === 'GRANTED' && <div className="card flex flex-wrap items-center justify-between gap-2 p-3 text-sm"><span>La consulta se está transcribiendo con IA.</span><button className="btn-ghost text-red-600" disabled={aiBusy} onClick={() => aiAction('revoke')}>Detener y borrar lo transcripto</button></div>}
        {role === 'PATIENT' && aiErr && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{aiErr}</p>}
        {live && <div className="flex flex-wrap items-center justify-center gap-2">
          <button onClick={() => toggle('audio')} className={mic ? 'btn-ghost' : 'btn bg-red-600 text-white'}>{mic ? '🎤 Micrófono' : '🔇 Silenciado'}</button>
          <button onClick={() => toggle('video')} className={cam ? 'btn-ghost' : 'btn bg-red-600 text-white'}>{cam ? '📷 Cámara' : '🚫 Cámara off'}</button>
          {role === 'DOCTOR' ? <button onClick={end} className="btn bg-red-600 text-white">Finalizar consulta</button> : <a href="/paciente/turnos" className="btn-ghost">Salir</a>}</div>}
      </div>
      <aside className="flex h-[480px] flex-col gap-3 lg:h-auto">
        {role === 'DOCTOR' && <div className="card"><p className="badge bg-slate-100 text-slate-600">HI DOC! AI</p>{!aiEnabled ? <p className="mt-2 text-xs text-slate-500">La transcripción con IA está disponible en el plan Premium.</p>
          : !live ? <p className="mt-2 text-xs text-slate-500">Cuando empiece la consulta vas a poder pedirle permiso al paciente para transcribirla.</p>
          : ai === 'NONE' ? <><p className="mt-2 text-xs text-slate-500">Transcribí la consulta y encontrá el borrador listo al terminar. El paciente tiene que aceptarlo en su pantalla.</p><button className="btn-accent mt-2 w-full" disabled={aiBusy} onClick={() => aiAction('request')}>Pedir permiso para transcribir</button></>
          : <p role="status" className="mt-2 text-sm">{{ REQUESTED: 'Esperando la respuesta del paciente…', GRANTED: '● Transcribiendo. El audio no se guarda.', DENIED: 'El paciente prefirió no transcribir. La consulta sigue normalmente.', REVOKED: 'El paciente retiró el permiso. Se borró lo transcripto.' }[ai]}</p>}
          {aiErr && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{aiErr}</p>}
          {hcHref && <a href={hcHref} target="_blank" className="btn-ghost mt-2 w-full">Abrir historia clínica</a>}</div>}
        <div className="card flex min-h-0 flex-1 flex-col p-3"><p className="label">Chat de la consulta</p>
          <div className="flex-1 space-y-2 overflow-y-auto py-2 text-sm" aria-live="polite" data-testid="chat">{msgs.map((m) => <p key={m.seq} className={`max-w-[85%] rounded-xl px-3 py-1.5 ${m.from === role ? 'ml-auto bg-brand-900 text-white' : 'bg-mist'}`}>{renderBody(m.body)}</p>)}
            {msgs.length === 0 && <p className="text-xs text-slate-400">{live ? 'Escribí un mensaje o compartí un archivo.' : 'El chat se habilita al comenzar la consulta.'}</p>}</div>
          {live && <form onSubmit={send} className="flex gap-2"><input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Mensaje…" className="input" aria-label="Mensaje" />
            <label className="btn-ghost cursor-pointer px-3" title="Compartir imagen o documento">📎<input type="file" hidden accept="application/pdf,image/*" onChange={(e) => { void sendFile(e.target.files?.[0]); e.target.value = ''; }} /></label>
            <button className="btn-primary px-3">➤</button></form>}</div>
      </aside>
    </div>
  );
}
