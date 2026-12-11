'use client';
import Link from 'next/link';
import { Form, Field } from '@/components/ui';
import { AuthShell } from '@/components/AuthShell';
import { requestReset } from '@/modules/auth/security-actions';
export default function Recuperar() {
  return (<AuthShell>
    <div className="card"><h1 className="mb-4 text-xl font-bold text-brand-900">Recuperar contraseña</h1>
      <Form action={requestReset} submit="Enviar enlace"><Field label="Email" name="email" type="email" autoComplete="email" required /></Form></div>
    <p className="mt-4 text-center text-sm"><Link className="font-semibold text-brand-600" href="/login">Volver a ingresar</Link></p></AuthShell>);
}
