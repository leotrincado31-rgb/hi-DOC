import { doctorStaff } from '@/modules/staff/access';
import { NewAppointmentView } from '@/components/staff/NewAppointmentView';

export default async function Page({ searchParams }: { searchParams: Promise<{ paciente?: string; dia?: string }> }) {
  return <NewAppointmentView staff={await doctorStaff()} {...await searchParams} />;
}
