import { doctorStaff } from '@/modules/staff/access';
import { AgendaView } from '@/components/staff/AgendaView';

export default async function Page({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  return <AgendaView staff={await doctorStaff()} dia={(await searchParams).dia} />;
}
