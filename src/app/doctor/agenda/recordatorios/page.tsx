import { doctorStaff } from '@/modules/staff/access';
import { RemindersView } from '@/components/staff/RemindersView';
export default async function Recordatorios() { return <RemindersView staff={await doctorStaff()} />; }
