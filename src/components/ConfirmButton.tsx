'use client';
/** Envía una acción con `id` sólo si el usuario confirma. */
export function ConfirmButton({ action, id, message, children }: { action: (fd: FormData) => Promise<void>; id: string; message: string; children: React.ReactNode }) {
  return <form action={action} onSubmit={(e) => { if (!confirm(message)) e.preventDefault(); }}><input type="hidden" name="id" value={id} /><button className="btn-ghost !text-red-600">{children}</button></form>;
}
