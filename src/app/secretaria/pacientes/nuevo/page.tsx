import { secretaryStaff } from '@/modules/staff/access';
import { PageTitle } from '@/components/Shell';
import { PatientForm } from '@/components/PatientForm';

export default async function Nuevo() {
  await secretaryStaff();
  return (<><PageTitle title="Nuevo paciente" sub="La ficha queda sin cuenta: el paciente no puede iniciar sesión con ella." /><PatientForm /></>);
}
