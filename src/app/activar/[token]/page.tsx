'use client';
import { use } from 'react';
import { Form, Field } from '@/components/ui';
import { AuthShell } from '@/components/AuthShell';
import { Duty } from '@/components/staff/Duty';
import { activate } from '@/modules/staff/actions';

export default function Activar({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  return (<AuthShell><div className="card"><h1 className="mb-4 text-xl font-bold text-brand-900">Activar usuario de secretaría</h1>
    <Form action={activate} submit="Activar"><input type="hidden" name="token" value={token} />
      <Field label="Elegí tu contraseña (mín. 10, letras y números)" name="password" type="password" autoComplete="new-password" required /><Duty /></Form></div></AuthShell>);
}
