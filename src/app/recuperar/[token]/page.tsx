'use client';
import { use } from 'react';
import { Form, Field } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { resetPassword } from '@/modules/auth/security-actions';
export default function Nueva({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  return (<main className="grid min-h-screen place-items-center p-4"><div className="w-full max-w-sm"><div className="mb-6 flex justify-center"><Logo /></div>
    <div className="card"><h1 className="mb-4 text-xl font-bold text-brand-900">Nueva contraseña</h1>
      <Form action={resetPassword} submit="Guardar contraseña"><input type="hidden" name="token" value={token} />
        <Field label="Nueva contraseña (mín. 10, letras y números)" name="password" type="password" autoComplete="new-password" required /></Form></div></div></main>);
}
