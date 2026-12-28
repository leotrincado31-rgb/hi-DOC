import Link from 'next/link';
import QRCode from 'qrcode';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getSession } from '@/lib/session';
import { decryptField } from '@/lib/crypto';
import { otpauthUrl } from '@/lib/totp';
import { Form, Field } from '@/components/ui';
import { confirmTotp, disableTotp, startTotpSetup, resendVerification } from '@/modules/auth/security-actions';
export const metadata = { title: 'Seguridad de la cuenta' };
export default async function Seg({ searchParams }: { searchParams: Promise<{ obligatorio?: string }> }) {
  const s = await getSession(); if (!s) redirect('/login');
  const sp = await searchParams;
  const u = await db.user.findUniqueOrThrow({ where: { id: s.uid } });
  const back = s.role === 'PATIENT' ? '/paciente' : s.role === 'SECRETARY' ? '/secretaria' : s.role === 'ADMIN' || s.role === 'SUPPORT' ? '/admin' : '/doctor';
  let qr = '', secret = '';
  if (u.totpSecretEnc && !u.totpEnabled) { secret = decryptField(u.totpSecretEnc); qr = await QRCode.toDataURL(otpauthUrl(u.email, secret), { margin: 1, width: 200 }); }
  return (<main className="mx-auto max-w-xl space-y-4 p-4">
    <Link href={back} className="text-sm text-brand-600">← Volver</Link><h1 className="text-2xl font-bold text-brand-900">Seguridad de la cuenta</h1>
    {sp.obligatorio && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Para el personal de administración la verificación en dos pasos es obligatoria.</p>}
    <section className="card"><h2 className="font-bold text-brand-900">Email</h2><p className="mt-1 text-sm">{u.email} — {u.emailVerified ? <b className="text-teal-700">confirmado</b> : <b className="text-amber-700">sin confirmar</b>}</p>
      {!u.emailVerified && <form action={resendVerification} className="mt-2"><button className="text-sm text-brand-600 underline">Reenviar enlace de confirmación</button></form>}</section>
    <section className="card"><h2 className="font-bold text-brand-900">Verificación en dos pasos (app autenticadora)</h2>
      {u.totpEnabled ? <><p className="mt-1 text-sm text-teal-700">Activada.</p>
        {s.role !== 'ADMIN' && s.role !== 'SUPPORT' && <div className="mt-3"><Form action={disableTotp} submit="Desactivar"><Field label="Contraseña" name="password" type="password" required /><Field label="Código actual" name="code" inputMode="numeric" autoComplete="one-time-code" required /></Form></div>}</>
      : u.totpSecretEnc ? <div className="mt-3 space-y-3"><p className="text-sm">Escaneá el QR con Google Authenticator, Authy, 1Password u otra app, y escribí el código de 6 dígitos.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}<img src={qr} alt="Código QR para la app autenticadora" width={200} height={200} />
          <p className="text-xs text-slate-500">¿No podés escanear? Clave manual: <code className="select-all break-all">{secret}</code></p>
          <Form action={confirmTotp} submit="Activar"><Field label="Código de 6 dígitos" name="code" inputMode="numeric" autoComplete="one-time-code" required /></Form></div>
      : <form action={startTotpSetup} className="mt-3"><p className="mb-3 text-sm text-slate-600">Agrega una segunda barrera: además de la contraseña, se pide un código de tu teléfono. Muy recomendado para profesionales.</p><button className="btn-primary">Configurar</button></form>}
    </section></main>);
}
