import { db } from '@/lib/db';
import { RegisterForm } from './RegisterForm';
export const metadata = { title: 'Crear cuenta' };
export default async function Registro() {
  const specialties = await db.specialty.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } });
  return <RegisterForm specialties={specialties} />;
}
