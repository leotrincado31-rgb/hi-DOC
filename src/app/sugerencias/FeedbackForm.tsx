'use client';
import { Form } from '@/components/ui';
import { sendFeedback } from '@/modules/ops/feedback-actions';
export function FeedbackForm({ page }: { page: string }) {
  return (<Form action={sendFeedback} submit="Enviar"><input type="hidden" name="page" value={page} />
    <div><label className="label" htmlFor="kind">Tipo</label><select id="kind" name="kind" className="input" defaultValue="SUGERENCIA"><option value="SUGERENCIA">Sugerencia / idea</option><option value="ERROR">Algo no funciona</option><option value="OTRO">Otro</option></select></div>
    <div><label className="label" htmlFor="message">Mensaje</label><textarea id="message" name="message" rows={5} maxLength={2000} className="input" required /></div></Form>);
}
