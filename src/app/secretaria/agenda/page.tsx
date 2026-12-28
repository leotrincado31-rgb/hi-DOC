import { secretaryStaff } from '@/modules/staff/access';
import { AgendaView } from '@/components/staff/AgendaView';

export default async function Page({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  return <AgendaView staff={await secretaryStaff()} dia={(await searchParams).dia} />;
}
