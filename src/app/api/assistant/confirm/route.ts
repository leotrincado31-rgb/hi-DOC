import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { rateLimit } from '@/lib/rate-limit';
import { doctorAiContext } from '@/modules/ai/doctor-context';
import { actionSchema, execute } from '@/modules/assistant/engine';

export async function POST(req: Request) {
  const c = await doctorAiContext(req); if (c instanceof NextResponse) return c;
  if (!rateLimit(`asst-do:${c.uid}`, 20, 60_000)) return new NextResponse('Demasiadas solicitudes', { status: 429 });
  const b = actionSchema.safeParse(await req.json().catch(() => null));
  if (!b.success) return new NextResponse('Acción inválida', { status: 400 });
  const r = await execute({ uid: c.uid, doctorId: c.doctor.id, doctorName: `Dr/a. ${c.doctor.user.firstName} ${c.doctor.user.lastName}` }, b.data);
  revalidatePath('/doctor'); revalidatePath('/doctor/agenda'); revalidatePath('/paciente/turnos');
  return NextResponse.json(r);
}
