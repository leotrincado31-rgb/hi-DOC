import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { limitsFor } from '@/modules/billing/limits';
import { ProviderNotConfigured } from '@/modules/ai/provider';
import { getSTTFor } from '@/modules/ai/registry';
import { callContext, isErr } from '@/modules/telemed/access';
import { grantCallAi, revokeCallAi } from '@/modules/telemed/ai';

// El médico PIDE transcribir; el paciente acepta, rechaza o retira el permiso.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await callContext(req, id); if (isErr(c)) return c;
  const b = z.object({ action: z.enum(['request', 'grant', 'deny', 'revoke']) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse('Pedido inválido', { status: 400 });
  const act = b.data.action;
  if ((act === 'request') !== (c.role === 'DOCTOR')) return new NextResponse('Prohibido', { status: 403 });
  // Retirar el permiso se puede siempre, incluso terminada la llamada
  if (act === 'revoke') { await revokeCallAi(c.appt, c.uid); await audit(c.uid, 'CALL_AI_REVOKE', 'Appointment', id); return NextResponse.json({ ok: true }); }
  if (!c.appt.callStartedAt || c.appt.callEndedAt) return new NextResponse('La videoconsulta no está en curso', { status: 409 });
  if (act === 'request') {
    if (!(await limitsFor(c.appt.doctorId)).aiEnabled) return new NextResponse('La transcripción requiere el plan Premium', { status: 402 });
    try { await getSTTFor(c.appt.doctorId); } catch (e) { if (e instanceof ProviderNotConfigured) return new NextResponse('Conectá un servicio de transcripción en «IA y audio» antes de usar esta función.', { status: 501 }); throw e; }
    const r = await db.appointment.updateMany({ where: { id, callAi: { in: ['NONE', 'REQUESTED'] } }, data: { callAi: 'REQUESTED' } });
    if (!r.count) return new NextResponse(c.appt.callAi === 'GRANTED' ? 'El paciente ya dio permiso' : 'El paciente no autorizó la transcripción', { status: 409 });
  } else if (act === 'grant') { if (!(await grantCallAi(c.appt, c.uid))) return new NextResponse('El pedido ya no está vigente', { status: 409 }); }
  else await db.appointment.updateMany({ where: { id, callAi: 'REQUESTED' }, data: { callAi: 'DENIED' } });
  await audit(c.uid, `CALL_AI_${act.toUpperCase()}`, 'Appointment', id);
  return NextResponse.json({ ok: true });
}
