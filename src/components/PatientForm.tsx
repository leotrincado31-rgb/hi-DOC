import { Form, Field } from '@/components/ui';
import { savePatient } from '@/modules/patients/actions';

type Values = { id?: string; firstName?: string; lastName?: string; documentNumber?: string | null; birthDate?: Date | null; phone?: string | null; email?: string | null; insuranceName?: string | null; insuranceNumber?: string | null };

export function PatientForm({ v = {} }: { v?: Values }) {
  return (<Form action={savePatient} submit={v.id ? 'Guardar cambios' : 'Cargar paciente'} className="card max-w-2xl">
    <input type="hidden" name="patientId" value={v.id ?? ''} />
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nombre" name="firstName" defaultValue={v.firstName} required />
      <Field label="Apellido" name="lastName" defaultValue={v.lastName} required />
      <Field label="DNI o documento" name="documentNumber" defaultValue={v.documentNumber ?? ''} />
      <Field label="Fecha de nacimiento" name="birthDate" type="date" defaultValue={v.birthDate?.toISOString().slice(0, 10) ?? ''} />
      <Field label="Teléfono" name="phone" type="tel" defaultValue={v.phone ?? ''} />
      <Field label="Email (sólo para avisos de turnos)" name="email" type="email" defaultValue={v.email ?? ''} />
      <Field label="Obra social o prepaga" name="insuranceName" defaultValue={v.insuranceName ?? ''} />
      <Field label="Número de afiliado" name="insuranceNumber" defaultValue={v.insuranceNumber ?? ''} />
    </div>
    {!v.id && <label className="flex gap-2 text-sm"><input type="checkbox" name="authorized" className="mt-1" /><span>El paciente me autorizó a registrar sus datos para su atención.</span></label>}
  </Form>);
}
