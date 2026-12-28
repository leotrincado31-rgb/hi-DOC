'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { currentStaff, doctorStaff } from '@/modules/staff/access';
import { decodeCsv } from './csv';
import { importPatients, type ImportReport } from './import';
import { createPatient, updatePatient } from './service';

type State = { error?: string; ok?: string } | undefined;

export async function savePatient(_: State, fd: FormData): Promise<State> {
  const { actor, base } = await currentStaff();
  const id = String(fd.get('patientId') ?? '');
  if (!id && fd.get('authorized') !== 'on') return { error: 'Confirmá que el paciente autorizó el registro de sus datos.' };
  const r = id ? await updatePatient(actor, id, Object.fromEntries(fd)) : await createPatient(actor, Object.fromEntries(fd));
  if (!r.ok) return { error: r.error };
  revalidatePath(`${base}/pacientes`, 'layout');
  // La secretaría no tiene ficha clínica a la que ir
  redirect(actor.secretary ? `${base}/pacientes` : `${base}/pacientes/${r.patientId}`);
}

export type ImportState = { error?: string; report?: ImportReport } | undefined;
/** Sólo el profesional. `intent=check` revisa la planilla sin crear nada. */
export async function importCsv(_: ImportState, fd: FormData): Promise<ImportState> {
  const { actor } = await doctorStaff();
  const file = fd.get('file');
  if (!(file instanceof File) || !file.size) return { error: 'Elegí un archivo CSV.' };
  if (file.size > 300 * 1024) return { error: 'El archivo es demasiado grande (máximo 300 KB).' };
  const dryRun = fd.get('intent') !== 'import';
  if (!dryRun && fd.get('authorized') !== 'on') return { error: 'Confirmá que estás autorizado a cargar estos datos.' };
  const r = await importPatients(actor, decodeCsv(new Uint8Array(await file.arrayBuffer())), dryRun);
  if ('error' in r) return r;
  if (!dryRun) revalidatePath('/doctor/pacientes', 'layout');
  return { report: r };
}
