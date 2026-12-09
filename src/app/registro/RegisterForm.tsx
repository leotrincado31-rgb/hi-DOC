'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Form, Field } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { register } from '@/modules/auth/actions';

export function RegisterForm({ specialties }: { specialties: { id: string; name: string }[] }) {
  const [kind, setKind] = useState<'PATIENT' | 'DOCTOR'>('PATIENT');
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-md"><div className="mb-6 flex justify-center"><Logo /></div>
        <div className="card">
          <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1" role="tablist">
            {([['PATIENT', 'Soy paciente'], ['DOCTOR', 'Soy médico/a']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setKind(k)} role="tab" aria-selected={kind === k}
                className={`rounded-lg py-2 text-sm font-semibold ${kind === k ? 'bg-white text-brand-900 shadow' : 'text-slate-500'}`}>{l}</button>
            ))}
          </div>
          <Form action={register} submit="Crear cuenta">
            <input type="hidden" name="kind" value={kind} />
            <div className="grid grid-cols-2 gap-3"><Field label="Nombre" name="firstName" required /><Field label="Apellido" name="lastName" required /></div>
            <Field label="Email" name="email" type="email" autoComplete="email" required />
            <Field label="Contraseña (mín. 10, letras y números)" name="password" type="password" autoComplete="new-password" required minLength={10} />
            {kind === 'DOCTOR' && (<>
              <div><label className="label" htmlFor="specialty">Especialidad principal</label>
                <select id="specialty" name="specialty" className="input" required defaultValue=""><option value="" disabled>Elegí…</option>{specialties.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
              <div className="grid grid-cols-2 gap-3"><Field label="Matrícula" name="licenseNumber" required /><Field label="Jurisdicción" name="licenseJurisdiction" placeholder="Ej: CABA" required /></div>
              <p className="rounded-xl bg-brand-50 p-3 text-xs text-brand-800">Tu perfil se publica sin la insignia de verificado hasta que subas tu documentación y nuestro equipo la revise.</p>
            </>)}
            <label className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" name="acceptTerms" className="mt-0.5" required />
              Acepto los términos y la política de privacidad, y el tratamiento de mis datos personales conforme a la Ley 25.326.</label>
          </Form>
        </div>
        <p className="mt-4 text-center text-sm text-slate-500">¿Ya tenés cuenta? <Link className="font-semibold text-brand-600" href="/login">Ingresá</Link></p>
      </div>
    </main>
  );
}
