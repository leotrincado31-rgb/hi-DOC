'use client';
import { useActionState, startTransition } from 'react';
import type { ReactNode } from 'react';

type State = { error?: string; ok?: string } | undefined;
/** Formulario con estado de servidor, errores y confirmación. */
export function Form({ action, children, submit, className = '' }: {
  action: (s: State, fd: FormData) => Promise<State>; children: ReactNode; submit: string; className?: string;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form className={`space-y-4 ${className}`} onSubmit={(e) => {
      // onSubmit (y no action=) evita que React 19 vacíe el formulario cuando hay un error de validación
      e.preventDefault(); const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => run(fd));
    }}>
      {children}
      {state?.error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{state.ok}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? 'Procesando…' : submit}</button>
    </form>
  );
}
export const Field = ({ label, name, type = 'text', ...rest }: { label: string; name: string; type?: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div><label className="label" htmlFor={name}>{label}</label><input id={name} name={name} type={type} className="input" {...rest} /></div>
);
