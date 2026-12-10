'use client';
import { Form, Field } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { verifyLogin2fa } from '@/modules/auth/security-actions';
export default function TwoFA() {
  return (<main className="grid min-h-screen place-items-center p-4"><div className="w-full max-w-sm"><div className="mb-6 flex justify-center"><Logo /></div>
    <div className="card"><h1 className="mb-1 text-xl font-bold text-brand-900">Verificación en dos pasos</h1>
      <p className="mb-4 text-sm text-slate-600">Ingresá el código de 6 dígitos de tu app autenticadora, o un código de recuperación.</p>
      <Form action={verifyLogin2fa} submit="Verificar"><Field label="Código" name="code" inputMode="text" autoComplete="one-time-code" required autoFocus /></Form></div></div></main>);
}
