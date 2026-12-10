'use client';
import { Form } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { LegalChecks } from '@/components/LegalChecks';
import { acceptCurrentTerms } from '@/modules/legal/actions';
export function AcceptForm({ role }: { role: 'PATIENT' | 'DOCTOR' }) {
  return (<main className="grid min-h-screen place-items-center p-4"><div className="w-full max-w-md"><div className="mb-6 flex justify-center"><Logo /></div>
    <div className="card"><h1 className="mb-1 text-xl font-bold text-brand-900">Actualizamos nuestros textos legales</h1>
      <p className="mb-4 text-sm text-slate-600">Para seguir usando HI DOC! necesitás leer y aceptar la versión vigente.</p>
      <Form action={acceptCurrentTerms} submit="Aceptar y continuar"><LegalChecks kind={role} /></Form></div></div></main>);
}
