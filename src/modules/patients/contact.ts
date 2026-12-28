/** Email al que se le puede escribir al paciente, o null. Los pacientes sin cuenta usan un email interno que no existe. */
export const patientEmail = (p: { createdByDoctorId: string | null; contactEmail: string | null; user: { email: string } }) =>
  p.createdByDoctorId ? p.contactEmail : p.user.email;
