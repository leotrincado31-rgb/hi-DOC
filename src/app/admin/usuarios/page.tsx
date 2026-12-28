import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { Panel, PageTitle, fmtDateTime } from '@/components/Shell';
import { confirmEmailManually } from '@/modules/admin/actions';
import { emailConfigured } from '@/lib/mail';
export const dynamic = 'force-dynamic';
const ROLE: Record<string, string> = { SECRETARY: 'Secretaría', DOCTOR: 'Médico', PATIENT: 'Paciente', ADMIN: 'Admin', SUPPORT: 'Soporte' };
export default async function Usuarios() {
  await requireRole('ADMIN');
  const users = await db.user.findMany({ orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, email: true, firstName: true, lastName: true, role: true, emailVerified: true, createdAt: true } });
  return (<>
    <PageTitle title="Usuarios" sub="Cuentas registradas. Datos de contacto únicamente: el admin no ve contenido clínico." />
    {!emailConfigured() && <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">No hay proveedor de email configurado (RESEND_API_KEY): los correos de confirmación no se envían. Podés confirmar el email de cada usuario a mano; el médico necesita email confirmado para publicar su perfil.</p>}
    <Panel title={`${users.length} usuario${users.length === 1 ? '' : 's'}`}>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-500"><th className="px-5 py-2.5">Nombre</th><th>Email</th><th>Rol</th><th>Alta</th><th className="pr-5">Email</th></tr></thead>
        <tbody>{users.map((u) => <tr key={u.id} className="border-b border-slate-50 last:border-0"><td className="px-5 py-3 font-medium">{u.firstName} {u.lastName}</td><td className="text-slate-600">{u.email}</td><td>{ROLE[u.role] ?? u.role}</td><td className="num text-slate-500">{fmtDateTime(u.createdAt)}</td>
          <td className="pr-5">{u.emailVerified ? <span className="badge bg-teal-500/10 text-teal-700">Confirmado</span> : <form action={confirmEmailManually}><input type="hidden" name="id" value={u.id} /><button className="btn-ghost !px-2.5 !py-1 text-xs">Confirmar a mano</button></form>}</td></tr>)}</tbody></table></div></Panel></>);
}
