import { NextResponse } from 'next/server';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { canAccessPatient } from '@/modules/clinical/access';
import { doctorAiContext } from '@/modules/ai/doctor-context';

export async function POST(req: Request, { params }: { params: Promise<{ pid: string }> }) {
  const { pid } = await params;
  const c = await doctorAiContext(req); if (c instanceof NextResponse) return c;
  const b = z.object({ useful: z.boolean(), engine: z.enum(['rules', 'llm']) }).safeParse(await req.json().catch(() => null));
  if (!b.success || !(await canAccessPatient(c.doctor.id, pid))) return new NextResponse('Pedido inválido', { status: 400 });
  await audit(c.uid, 'AI_SUMMARY_FEEDBACK', 'Patient', pid, b.data);
  return NextResponse.json({ ok: true });
}
