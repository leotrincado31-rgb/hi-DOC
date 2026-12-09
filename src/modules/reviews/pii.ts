/** Detecta datos personales/identificables en el comentario (no se permiten en opiniones públicas). */
export function findPII(text: string): string | null {
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) return 'emails';
  if (/https?:\/\/|www\./i.test(text)) return 'enlaces';
  if (/(?:\d[\s.-]?){7,}/.test(text)) return 'números largos (teléfonos o documentos)';
  return null;
}
