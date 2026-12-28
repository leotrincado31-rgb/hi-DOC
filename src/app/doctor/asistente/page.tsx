import Link from 'next/link';
import { currentDoctor } from '@/modules/clinical/access';
import { limitsFor } from '@/modules/billing/limits';
import { getSTTFor } from '@/modules/ai/registry';
import { PageTitle } from '@/components/Shell';
import { AssistantChat } from '@/components/assistant/AssistantChat';
export const metadata = { title: 'Asistente' };

export default async function Asistente() {
  const { doctor } = await currentDoctor();
  if (!(await limitsFor(doctor.id)).aiEnabled) return (<><PageTitle title="Asistente" /><div className="card max-w-xl"><p className="text-sm">El asistente de agenda forma parte del plan Premium.</p><Link href="/precios" className="btn-accent mt-3">Ver planes</Link></div></>);
  const voice = await getSTTFor(doctor.id).then(() => true, () => false);
  return (<><PageTitle title="Asistente" sub="Pedile lo que necesitás de tu agenda. Antes de cambiar algo, siempre te pide confirmación." /><AssistantChat voice={voice} /></>);
}
