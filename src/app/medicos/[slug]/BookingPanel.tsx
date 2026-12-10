'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { bookAppointment } from '@/modules/agenda/actions';

type S = { iso: string; type: 'IN_PERSON' | 'VIRTUAL'; day: number; wd: number };
const fmtDay = (iso: string) => new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso));
const fmtHour = (iso: string) => new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso));

function InvoiceFields() {
  const [on, setOn] = useState(false);
  return (<div className="rounded-xl bg-slate-50 p-3 text-sm"><label className="flex items-center gap-2 font-medium"><input type="checkbox" name="wantInvoice" checked={on} onChange={(e) => setOn(e.target.checked)} /> Quiero factura</label>
    {on && (<div className="mt-2 space-y-2"><input name="invoiceName" className="input" placeholder="Nombre o razón social" maxLength={120} required />
      <input name="invoiceTaxId" className="input" inputMode="numeric" placeholder="DNI, CUIL o CUIT (sólo números)" maxLength={14} required />
      <select name="invoiceCondition" className="input" required defaultValue=""><option value="" disabled>Condición frente al IVA…</option><option value="CONSUMIDOR_FINAL">Consumidor final</option><option value="MONOTRIBUTO">Monotributista</option><option value="RESP_INSCRIPTO">Responsable inscripto</option><option value="EXENTO">Exento</option></select>
      <p className="text-xs text-slate-500">El profesional emite la factura por fuera de HI DOC! (ARCA/AFIP) y te la envía por su cuenta.</p></div>)}</div>);
}

export function BookingPanel({ doctorId, slots, logged, anon }: { doctorId: string; slots: S[]; logged: boolean; anon: boolean }) {
  const [state, run, pending] = useActionState(bookAppointment, undefined);
  const [sel, setSel] = useState<S | null>(null);
  const days = [...new Set(slots.map((s) => s.day))];
  const [day, setDay] = useState(days[0]);
  return (
    <aside className="card h-fit md:sticky md:top-4"><h2 className="mb-3 font-bold text-brand-900">Reservar turno</h2>
      {slots.length === 0 ? <p className="text-sm text-slate-500">Sin turnos disponibles por el momento.</p> : (<>
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1">{days.map((dy) => { const f = slots.find((s) => s.day === dy)!;
          return <button key={dy} onClick={() => { setDay(dy); setSel(null); }} className={`whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold ${dy === day ? 'border-brand-900 bg-brand-900 text-white' : 'border-slate-200'}`}>{fmtDay(f.iso)}</button>; })}</div>
        <div className="grid grid-cols-3 gap-2">{slots.filter((s) => s.day === day).map((s) => (
          <button key={s.iso} onClick={() => setSel(s)} className={`rounded-xl border py-2 text-sm font-semibold ${sel?.iso === s.iso ? 'border-teal-500 bg-teal-500/10 text-teal-600' : 'border-slate-200 hover:border-brand-500'}`}>{fmtHour(s.iso)}</button>))}</div>
        {sel && (anon || !logged) ? (<div className="mt-4 rounded-xl bg-brand-50 p-3 text-sm">Para reservar necesitás una cuenta de paciente.<div className="mt-2 flex gap-2"><Link href="/login" className="btn-ghost flex-1">Ingresar</Link><Link href="/registro" className="btn-primary flex-1">Crear cuenta</Link></div></div>)
          : sel && (<form action={run} className="mt-4 space-y-3"><input type="hidden" name="doctorId" value={doctorId} /><input type="hidden" name="startsAt" value={sel.iso} /><input type="hidden" name="type" value={sel.type} />
            <p className="text-sm">{fmtDay(sel.iso)} · {fmtHour(sel.iso)} · <b>{sel.type === 'VIRTUAL' ? 'Videoconsulta' : 'Presencial'}</b></p>
            <textarea name="reason" maxLength={300} placeholder="Motivo de la consulta (opcional)" className="input" rows={2} />
            <InvoiceFields />
            <p className="text-xs text-slate-500">Al reservar autorizás a este profesional a acceder a tu historia clínica. Podés revocarlo cuando quieras desde Privacidad.</p>
            <button className="btn-accent w-full" disabled={pending}>{pending ? 'Reservando…' : 'Confirmar turno'}</button></form>)}
        {state?.error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-2 text-sm text-red-700">{state.error}{state.error.includes('Mis datos') && <> <Link href="/paciente/datos" className="font-semibold underline">Ir a Mis datos</Link></>}</p>}
        {state?.ok && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-2 text-sm text-emerald-700">{state.ok} <Link href="/paciente/turnos" className="font-semibold underline">Ver mis turnos</Link></p>}
      </>)}
    </aside>
  );
}
