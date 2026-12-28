'use client';
import { Form } from '@/components/ui';
import { payAppointment } from '@/modules/mercadopago/actions';
export function PayButton({ id, label }: { id: string; label: string }) {
  return <Form action={payAppointment} submit={label}><input type="hidden" name="id" value={id} /></Form>;
}
