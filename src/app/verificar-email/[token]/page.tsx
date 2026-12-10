import Link from 'next/link';
import { db } from '@/lib/db';
import { consumeToken } from '@/modules/auth/email-tokens';
export const metadata = { title: 'Confirmar email' };
export default async function V({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const uid = await consumeToken(token, 'VERIFY_EMAIL');
  if (uid) await db.user.update({ where: { id: uid }, data: { emailVerified: true } });
  return (<main className="grid min-h-screen place-items-center p-4"><div className="card max-w-sm text-center">
    <h1 className="text-xl font-bold text-brand-900">{uid ? 'Email confirmado' : 'Enlace inválido o vencido'}</h1>
    <p className="mt-2 text-sm text-slate-600">{uid ? 'Ya podés seguir usando HI DOC!.' : 'Pedí un nuevo enlace desde «Seguridad de la cuenta».'}</p>
    <Link href="/login" className="btn-primary mt-4 inline-block">Ir a ingresar</Link></div></main>);
}
