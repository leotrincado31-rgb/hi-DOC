'use client';
import { useState } from 'react';
import { Form } from '@/components/ui';
import { createLink, checkPayments } from '@/modules/mercadopago/actions';

export function OnlinePay({ appointmentId, link, canCreate, hasCharges }: { appointmentId: string; link: string | null; canCreate: boolean; hasCharges: boolean }) {
  const [copied, setCopied] = useState(false);
  const id = <input type="hidden" name="id" value={appointmentId} />;
  return (<div className="space-y-3 border-t border-slate-200 pt-4">
    <h3 className="text-sm font-bold text-brand-900">Cobrar con Mercado Pago</h3>
    {link ? <div className="flex flex-wrap items-center gap-2"><input readOnly aria-label="Link de pago" value={link} className="input min-w-0 flex-1" onFocus={(e) => e.target.select()} />
      <button type="button" className="btn-ghost" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? 'Copiado' : 'Copiar link'}</button></div>
      : canCreate && <Form action={createLink} submit="Crear link de pago" className="max-w-xs">{id}</Form>}
    {hasCharges && <Form action={checkPayments} submit="Verificar pago" className="max-w-xs">{id}</Form>}
    {link && <p className="text-xs text-slate-500">Mandáselo al paciente. Cuando pague, el cobro se registra solo.</p>}
  </div>);
}
