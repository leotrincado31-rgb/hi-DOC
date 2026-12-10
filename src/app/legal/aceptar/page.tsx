import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { hasAcceptedCurrent } from '@/modules/legal/gate';
import { AcceptForm } from './AcceptForm';
export const metadata = { title: 'Aceptar términos' };
export default async function Aceptar() {
  const s = await getSession(); if (!s) redirect('/login');
  if (await hasAcceptedCurrent(s.uid, s.role)) redirect(s.role === 'PATIENT' ? '/paciente' : '/doctor');
  return <AcceptForm role={s.role === 'PATIENT' ? 'PATIENT' : 'DOCTOR'} />;
}
