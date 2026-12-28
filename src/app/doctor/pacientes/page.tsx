import { doctorStaff } from '@/modules/staff/access';
import { PatientsView } from '@/components/staff/PatientsView';

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  return <PatientsView staff={await doctorStaff()} q={(await searchParams).q} />;
}
