'use client';
import { Form } from '@/components/ui';
import { AuthShell } from '@/components/AuthShell';
import { LegalChecks } from '@/components/LegalChecks';
import { acceptCurrentTerms } from '@/modules/legal/actions';
export function AcceptForm({ role }: { role: 'PATIENT' | 'DOCTOR' }) {
  return (<AuthShell wide><div className="card"><h1 className="mb-1 text-xl font-bold tracking-[-0.02em]">Actualizamos nuestros textos legales</h1>
    <p className="mb-4 text-sm text-slate-600">Para seguir usando HI DOC! necesitás leer y aceptar la versión vigente.</p>
    <Form action={acceptCurrentTerms} submit="Aceptar y continuar"><LegalChecks kind={role} /></Form></div></AuthShell>);
}
