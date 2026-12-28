import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { PatientForm } from '@/components/PatientForm';

export default async function Nuevo() {
  await currentDoctor();
  return (<><PageTitle title="Nuevo paciente" sub="La ficha queda sin cuenta: el paciente no puede iniciar sesión con ella." /><PatientForm /></>);
}
