import { secretaryStaff } from '@/modules/staff/access';
import { AppointmentView } from '@/components/staff/AppointmentView';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dia?: string }> }) {
  return <AppointmentView staff={await secretaryStaff()} id={(await params).id} dia={(await searchParams).dia} />;
}
