'use server';
import { revalidatePath } from 'next/cache';
import { currentStaff } from '@/modules/staff/access';
import { collect, setFee, voidCollection, type CollectResult } from './service';
import { parseAmount } from './methods';

type State = { error?: string; ok?: string } | undefined;
async function run(fn: (a: { uid: string; doctorId: string; secretary: boolean }) => Promise<CollectResult>, ok: string): Promise<State> {
  const { actor, base } = await currentStaff();
  const r = await fn(actor);
  if (!r.ok) return { error: r.error };
  revalidatePath(`${base}/agenda`, 'layout');
  return { ok };
}
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '');
const BAD = { error: 'Importe inválido: usá pesos enteros, sin centavos.' };

export async function saveFee(_: State, fd: FormData): Promise<State> {
  const fee = parseAmount(str(fd, 'fee'));
  return fee == null ? BAD : run((a) => setFee(a, str(fd, 'id'), fee), 'Valor guardado.');
}
export async function addCollection(_: State, fd: FormData): Promise<State> {
  const amount = parseAmount(str(fd, 'amount'));
  const fee = fd.has('fee') ? parseAmount(str(fd, 'fee')) : undefined;
  if (amount == null || fee === null) return BAD;
  return run((a) => collect(a, str(fd, 'id'), { amount, method: str(fd, 'method'), note: str(fd, 'note'), fee }), 'Cobro registrado.');
}
export async function cancelCollection(_: State, fd: FormData): Promise<State> {
  return run((a) => voidCollection(a, str(fd, 'collectionId'), str(fd, 'reason')), 'Cobro anulado.');
}
