'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { currentDoctor } from '@/modules/clinical/access';
import { createPatient, updatePatient } from './service';

type State = { error?: string; ok?: string } | undefined;

export async function savePatient(_: State, fd: FormData): Promise<State> {
  const { session, doctor } = await currentDoctor();
  const actor = { uid: session.uid, doctorId: doctor.id };
  const id = String(fd.get('patientId') ?? '');
  if (!id && fd.get('authorized') !== 'on') return { error: 'Confirmá que el paciente autorizó el registro de sus datos.' };
  const r = id ? await updatePatient(actor, id, Object.fromEntries(fd)) : await createPatient(actor, Object.fromEntries(fd));
  if (!r.ok) return { error: r.error };
  revalidatePath('/doctor/pacientes', 'layout');
  redirect(`/doctor/pacientes/${r.patientId}`);
}
