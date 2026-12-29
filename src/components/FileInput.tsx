'use client';
import { MAX_UPLOAD_MB, TOO_BIG } from '@/lib/upload-limit';
/** Avisa antes de enviar si el archivo es demasiado grande. */
export function FileInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (<><input type="file" name="file" accept="application/pdf,image/*" className="input" required {...props}
    onChange={(e) => { const f = e.target.files?.[0]; e.target.setCustomValidity(f && f.size > MAX_UPLOAD_MB * 1024 * 1024 ? TOO_BIG : ''); e.target.reportValidity(); }} />
    <p className="mt-1 text-xs text-slate-500">PDF o imagen, hasta {MAX_UPLOAD_MB} MB.</p></>);
}
