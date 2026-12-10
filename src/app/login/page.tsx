'use client';
import Link from 'next/link';
import { Form, Field } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { login } from '@/modules/auth/actions';
export default function Login() {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-sm"><div className="mb-6 flex justify-center"><Logo /></div>
        <div className="card"><h1 className="mb-4 text-xl font-bold text-brand-900">Ingresar</h1>
          <Form action={login} submit="Ingresar">
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Contraseña" name="password" type="password" autoComplete="current-password" required />
          </Form>
        </div>
        <p className="mt-3 text-center text-sm"><Link className="text-brand-600" href="/recuperar">Olvidé mi contraseña</Link></p>
        <p className="mt-4 text-center text-sm text-slate-500">¿No tenés cuenta? <Link className="font-semibold text-brand-600" href="/registro">Registrate gratis</Link></p>
      </div>
    </main>
  );
}
