import { db } from '@/lib/db';
import { audit } from '@/lib/audit';
import { mapHeader, parseCsv, parseDate, type Column } from './csv';
import { createPatient, patientInput } from './service';

export const MAX_ROWS = 500;
export type ImportReport = { total: number; created: number; duplicates: string[]; errors: string[]; dryRun: boolean };
type Actor = { uid: string; doctorId: string };
type Known = { firstName: string; lastName: string; documentNumber: string | null; birthDate: Date | null; phone: string | null; email: string | null };

const low = (s: string) => s.trim().toLocaleLowerCase('es');
/** Ante la duda no se crea: mismo documento, o mismo nombre sin ningún dato que demuestre que son personas distintas. */
function same(a: Known, b: Known) {
  if (a.documentNumber && b.documentNumber) return a.documentNumber === b.documentNumber;
  if (low(a.firstName) !== low(b.firstName) || low(a.lastName) !== low(b.lastName)) return false;
  if (a.birthDate && b.birthDate) return a.birthDate.getTime() === b.birthDate.getTime();
  if (a.phone && b.phone && a.phone.replace(/\D/g, '') !== b.phone.replace(/\D/g, '') && !(a.email && a.email === b.email)) return false;
  return true;
}

export async function importPatients(a: Actor, text: string, dryRun: boolean): Promise<ImportReport | { error: string }> {
  const rows = parseCsv(text).filter((r) => r.some((c) => c.trim()));
  if (rows.length < 2) return { error: 'La planilla necesita una fila de títulos y al menos un paciente.' };
  const cols = mapHeader(rows[0]);
  if (cols.firstName === undefined || cols.lastName === undefined) return { error: 'No encontré las columnas «Nombre» y «Apellido» en la primera fila.' };
  if (rows.length - 1 > MAX_ROWS) return { error: `Son ${rows.length - 1} filas: importá de a ${MAX_ROWS} como máximo.` };

  const grants = await db.patientAccessGrant.findMany({ where: { doctorId: a.doctorId, revokedAt: null }, include: { patient: { include: { user: true } } } });
  const known: Known[] = grants.map(({ patient: p }) => ({ firstName: p.user.firstName, lastName: p.user.lastName, documentNumber: p.documentNumber, birthDate: p.birthDate, phone: p.user.phone, email: p.contactEmail ?? p.user.email }));
  const report: ImportReport = { total: rows.length - 1, created: 0, duplicates: [], errors: [], dryRun };

  for (const [i, row] of rows.slice(1).entries()) {
    const get = (k: Column) => (cols[k] === undefined ? '' : (row[cols[k]!] ?? '').trim());
    const line = `Fila ${i + 2} (${`${get('lastName')} ${get('firstName')}`.trim() || 'sin nombre'})`;
    const birthDate = parseDate(get('birthDate'));
    if (birthDate === null) { report.errors.push(`${line}: fecha de nacimiento inválida (usá día/mes/año).`); continue; }
    const raw = { firstName: get('firstName'), lastName: get('lastName'), documentNumber: get('documentNumber'), birthDate, phone: get('phone'), email: get('email'), insuranceName: get('insuranceName'), insuranceNumber: get('insuranceNumber') };
    const p = patientInput.safeParse(raw);
    if (!p.success) { report.errors.push(`${line}: ${p.error.issues[0].message}.`); continue; }
    if (known.some((k) => same(k, p.data))) { report.duplicates.push(line); continue; }
    if (!dryRun) {
      const r = await createPatient(a, raw);
      if (!r.ok) { report.duplicates.push(line); continue; }
    }
    known.push(p.data); report.created++;
  }
  if (!dryRun) await audit(a.uid, 'PATIENT_IMPORT', 'Doctor', a.doctorId, { created: report.created, duplicates: report.duplicates.length, errors: report.errors.length });
  return report;
}
