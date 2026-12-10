'use client';
import { Form, Field } from '@/components/ui';
import { savePhone } from '@/modules/auth/profile-actions';
export function PhoneForm({ phone }: { phone: string }) {
  return <Form action={savePhone} submit="Guardar teléfono"><Field label="Teléfono (con código de área)" name="phone" type="tel" defaultValue={phone} placeholder="+54 11 5555 0000" autoComplete="tel" required /></Form>;
}
