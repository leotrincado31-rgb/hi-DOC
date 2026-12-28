'use client';
import { useActionState, startTransition } from 'react';
import { importCsv } from '@/modules/patients/actions';

export function ImportForm() {
  const [st, run, pending] = useActionState(importCsv, undefined);
  const r = st?.report;
  const list = (title: string, items: string[]) => !!items.length && <div><b>{title} ({items.length})</b><ul className="mt-1 max-h-48 list-disc overflow-y-auto pl-5">{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;
  return (<form className="card max-w-2xl space-y-4" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => run(fd)); }}>
    <div><label className="label" htmlFor="file">Archivo CSV</label><input id="file" name="file" type="file" accept=".csv,text/csv" className="input" required /></div>
    <label className="flex gap-2 text-sm"><input type="checkbox" name="authorized" className="mt-1" /><span>Estos pacientes me autorizaron a registrar sus datos para su atención.</span></label>
    <div className="flex flex-wrap gap-2"><button name="intent" value="check" className="btn-ghost flex-1" disabled={pending}>Revisar sin importar</button><button name="intent" value="import" className="btn-primary flex-1" disabled={pending}>Importar</button></div>
    {pending && <p role="status" className="text-sm text-slate-500">Procesando…</p>}
    {st?.error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{st.error}</p>}
    {r && !pending && <div role="status" className="space-y-3 rounded-xl bg-mist p-3 text-sm">
      <p><b>{r.dryRun ? `Se crearían ${r.created}` : `Se crearon ${r.created}`} de {r.total}.</b>{r.dryRun && ' Todavía no se guardó nada.'}</p>
      {list('Ya cargados o repetidos: se omiten', r.duplicates)}{list('Con errores: se omiten', r.errors)}</div>}
  </form>);
}
