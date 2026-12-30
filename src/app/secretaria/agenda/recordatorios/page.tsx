import { secretaryStaff } from '@/modules/staff/access';
import { RemindersView } from '@/components/staff/RemindersView';
export default async function Recordatorios() { return <RemindersView staff={await secretaryStaff()} />; }
