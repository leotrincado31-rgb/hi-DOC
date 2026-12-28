import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { ImportForm } from './ImportForm';
import { MAX_ROWS } from '@/modules/patients/import';

export default async function Importar() {
  await currentDoctor();
  return (<><PageTitle title="Importar pacientes" sub={`Hasta ${MAX_ROWS} por archivo. La primera fila lleva los títulos: Nombre y Apellido son obligatorios; DNI, Fecha de nacimiento, Teléfono, Email, Obra social y Número de afiliado, opcionales.`} /><ImportForm /></>);
}
