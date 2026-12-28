export const STATUS_BADGE: Record<string, [string, string]> = {
  SCHEDULED: ['Pendiente', 'bg-slate-100 text-slate-600'], CONFIRMED: ['Confirmado', 'bg-brand-50 text-brand-600'], IN_PROGRESS: ['En consulta', 'bg-brand-900 text-white'],
  COMPLETED: ['Atendido', 'bg-teal-500/10 text-teal-700'], NO_SHOW: ['Ausente', 'bg-red-50 text-red-700'],
  CANCELLED_BY_PATIENT: ['Canceló el paciente', 'bg-red-50 text-red-700'], CANCELLED_BY_DOCTOR: ['Cancelado', 'bg-red-50 text-red-700'],
};
