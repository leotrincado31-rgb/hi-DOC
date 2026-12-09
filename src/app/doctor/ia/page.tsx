import Link from 'next/link';
import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { limitsFor } from '@/modules/billing/limits';
import { PageTitle } from '@/components/Shell';
import { Form } from '@/components/ui';
import { LLM_INFO, STT_INFO } from '@/modules/ai/adapters';
import { saveAiConfig, removeAiConfig } from '@/modules/ai/config-actions';
export const metadata = { title: 'IA y audio' };

export default async function IaConfig() {
  const { doctor } = await currentDoctor();
  const [lim, c] = await Promise.all([limitsFor(doctor.id), db.doctorAiConfig.findUnique({ where: { doctorId: doctor.id } })]);
  if (!lim.aiEnabled) return (<><PageTitle title="IA y audio" /><div className="card max-w-xl"><p className="text-sm">HI DOC! AI forma parte del plan Premium.</p><Link href="/precios" className="btn-accent mt-3">Ver planes</Link></div></>);
  return (<><PageTitle title="IA y audio" sub="Conectá tu propia cuenta de IA: vos elegís el proveedor y el costo lo asumís en tu cuenta." />
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <section className="card"><Form action={saveAiConfig} submit="Verificar y guardar">
        <h2 className="font-bold text-brand-900">Inteligencia artificial</h2>
        <div><label className="label" htmlFor="llmProvider">Proveedor</label>
          <select id="llmProvider" name="llmProvider" className="input" defaultValue={c?.llmProvider ?? ''}><option value="">— Sin IA generativa (motor de reglas) —</option>
            {Object.entries(LLM_INFO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="llmModel">Modelo</label><input id="llmModel" name="llmModel" className="input" defaultValue={c?.llmModel ?? ''} placeholder="Ej: claude-sonnet-5-5" autoComplete="off" /></div>
          <div><label className="label" htmlFor="llmKey">Clave de API {c?.llmKeyLast4 && <span className="normal-case text-teal-600">(guardada ••••{c.llmKeyLast4})</span>}</label>
            <input id="llmKey" name="llmKey" type="password" className="input" placeholder={c?.llmKeyLast4 ? 'Dejar vacío para conservarla' : 'Pegá tu clave'} autoComplete="off" /></div></div>
        <h2 className="pt-2 font-bold text-brand-900">Transcripción de audio</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="sttProvider">Servicio</label>
            <select id="sttProvider" name="sttProvider" className="input" defaultValue={c?.sttProvider ?? ''}><option value="">— Sin transcripción de audio —</option>
              {Object.entries(STT_INFO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
          <div><label className="label" htmlFor="sttKey">Clave de API {c?.sttKeyLast4 && <span className="normal-case text-teal-600">(guardada ••••{c.sttKeyLast4})</span>}</label>
            <input id="sttKey" name="sttKey" type="password" className="input" placeholder="Si usás OpenAI para ambos, dejala vacía" autoComplete="off" /></div></div>
        <label className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><input type="checkbox" name="accept" className="mt-0.5" defaultChecked={!!c?.acceptedTermsAt} required />
          <span>Entiendo que uso <b>mi propia cuenta</b>: los datos clínicos de la consulta (sin nombre ni documento del paciente) se envían a ese proveedor bajo <b>mis</b> términos con él, pueden implicar transferencia internacional de datos, y soy responsable de usar un plan que <b>no retenga ni entrene</b> con esos datos. Informaré al paciente (consentimiento).</span></label>
      </Form></section>
      <aside className="space-y-3">
        <div className="card text-sm"><h3 className="font-bold text-brand-900">Estado</h3>
          <p className="mt-2">IA: {c?.llmProvider ? <b>{LLM_INFO[c.llmProvider as keyof typeof LLM_INFO]?.label} · {c.llmModel}</b> : <span className="text-slate-500">motor de reglas (sin IA generativa)</span>}</p>
          <p>Audio: {c?.sttProvider ? <b>{STT_INFO[c.sttProvider as keyof typeof STT_INFO]?.label.split(' (')[0]}</b> : <span className="text-slate-500">no configurado</span>}</p>
          <div className="mt-3 flex gap-3 text-xs">{c?.llmProvider && <form action={removeAiConfig}><input type="hidden" name="what" value="llm" /><button className="text-red-600 underline">Quitar clave de IA</button></form>}
            {c?.sttProvider && <form action={removeAiConfig}><input type="hidden" name="what" value="stt" /><button className="text-red-600 underline">Quitar clave de audio</button></form>}</div></div>
        <div className="card text-xs text-slate-600"><h3 className="text-sm font-bold text-brand-900">Antes de empezar</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-4">
            <li>Una suscripción de consumo (ChatGPT Plus, Claude Pro, Gemini Advanced) <b>no incluye API</b>. Necesitás crear una clave en la consola del proveedor ({Object.values(LLM_INFO).map((v) => v.console).join(', ')}) y cargar saldo.</li>
            <li>Usá un plan <b>de pago</b>: algunos planes gratuitos usan tus datos para entrenar.</li>
            <li>Tu clave se guarda cifrada, nunca vuelve al navegador y podés quitarla cuando quieras.</li>
            <li>Verificamos la clave con una llamada real antes de guardarla.</li></ul></div></aside></div></>);
}
