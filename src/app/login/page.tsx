'use client';
import Link from 'next/link';
import { Form, Field } from '@/components/ui';
import { AuthShell } from '@/components/AuthShell';
import { login } from '@/modules/auth/actions';
export default function Login() {
  return (
    <AuthShell>
        <div className="card"><h1 className="mb-1 text-[22px] font-bold tracking-[-0.03em]">Ingresar</h1><p className="mb-5 text-sm text-slate-500">Accedé a tu cuenta de HI DOC!</p>
          <Form action={login} submit="Ingresar">
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Contraseña" name="password" type="password" autoComplete="current-password" required />
          </Form>
        </div>
        <p className="mt-3 text-center text-sm"><Link className="text-brand-600" href="/recuperar">Olvidé mi contraseña</Link></p>
        <p className="mt-4 text-center text-sm text-slate-500">¿No tenés cuenta? <Link className="font-semibold text-brand-600" href="/registro">Registrate gratis</Link></p>
      </AuthShell>
  );
}
