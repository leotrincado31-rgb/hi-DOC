import { Form, Field } from '@/components/ui';
import { fmtDateTime, money } from '@/components/Shell';
import { saveFee, addCollection, cancelCollection } from '@/modules/collections/actions';
import { METHODS, METHOD_LABEL, balanceOf, type Method } from '@/modules/collections/methods';

type Item = { id: string; amount: number; method: string; note: string | null; createdAt: Date; voidedAt: Date | null; voidReason: string | null; externalId?: string | null };

export function CollectionPanel({ appointmentId, fee, suggestedFee, currency, list, cancelled, canManage, online }: { online?: React.ReactNode; appointmentId: string; fee: number | null; suggestedFee: number | null; currency: string; list: Item[]; cancelled: boolean; canManage: boolean }) {
  const { paid, due } = balanceOf(fee, list);
  const $ = (n: number | null) => money(n, currency);
  return (<section id="cobro" className="card space-y-4 lg:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-brand-900">Cobro</h2>
      {fee != null && (due ? <span className="badge bg-[#FFF1E6] text-[#B4540A]">Falta cobrar {$(due)}</span> : <span className="badge bg-teal-500/10 text-teal-700">Pagado</span>)}</div>
    <dl className="grid grid-cols-3 gap-2 text-sm">{([['Valor', fee], ['Cobrado', paid], ['Saldo', due]] as const).map(([l, v]) => <div key={l}><dt className="label">{l}</dt><dd className="num font-semibold">{$(v)}</dd></div>)}</dl>
    {!!list.length && <ul className="space-y-2">{list.map((c) => <li key={c.id} className="rounded-lg bg-mist px-3 py-2 text-sm">
      <span className={c.voidedAt ? 'text-slate-400 line-through' : ''}><b className="num">{$(c.amount)}</b> · {METHOD_LABEL[c.method as Method]} · {fmtDateTime(c.createdAt)}{c.note && ` · ${c.note}`}</span>
      {c.voidedAt ? <span className="block text-xs text-red-700">Anulado el {fmtDateTime(c.voidedAt)}: {c.voidReason}</span>
        : canManage && !c.externalId && <details className="mt-1"><summary className="cursor-pointer text-xs font-semibold text-red-600">Anular</summary>
          <Form action={cancelCollection} submit="Confirmar anulación" className="mt-2 max-w-sm"><input type="hidden" name="collectionId" value={c.id} /><input name="reason" aria-label="Motivo de la anulación" placeholder="Motivo de la anulación" className="input" maxLength={200} required /></Form></details>}</li>)}</ul>}
    {!cancelled && (fee == null || !!due) && <Form key={`${paid}-${fee}`} action={addCollection} submit="Registrar cobro" className="max-w-xl"><input type="hidden" name="id" value={appointmentId} />
      <div className="grid gap-3 sm:grid-cols-2">
        {fee == null && <Field label="Valor de la consulta" name="fee" inputMode="numeric" defaultValue={suggestedFee ?? ''} required />}
        <Field label="Importe que paga ahora" name="amount" inputMode="numeric" defaultValue={due ?? suggestedFee ?? ''} required />
        <div><label className="label" htmlFor="method">Medio de pago</label><select id="method" name="method" className="input">{METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select></div>
        <Field label="Nota (opcional)" name="note" maxLength={200} /></div></Form>}
    {online}
    {canManage && !cancelled && fee != null && <details><summary className="cursor-pointer text-sm font-semibold text-brand-600">Cambiar el valor de la consulta</summary>
      <Form key={fee} action={saveFee} submit="Guardar valor" className="mt-2 max-w-xs"><input type="hidden" name="id" value={appointmentId} /><Field label="Valor nuevo" name="fee" inputMode="numeric" defaultValue={fee} required /></Form></details>}
    <p className="text-xs text-slate-500">Los cobros cargados a mano son un registro interno: no mueven dinero. Ninguno reemplaza la factura.</p>
  </section>);
}
