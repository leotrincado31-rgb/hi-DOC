import { AuthShell } from '@/components/AuthShell';
import { logout } from '@/modules/auth/actions';

export default function SinAcceso() {
  return (<AuthShell><div className="card space-y-4"><h1 className="text-xl font-bold text-brand-900">Sin acceso</h1>
    <p className="text-sm">Tu usuario ya no tiene acceso a esta agenda. Consultá con el profesional.</p><form action={logout}><button className="btn-primary w-full">Cerrar sesión</button></form></div></AuthShell>);
}
