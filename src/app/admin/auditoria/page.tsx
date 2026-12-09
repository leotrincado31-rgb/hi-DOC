import { db } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { PageTitle, fmtDateTime } from '@/components/Shell';
export default async function Aud() {
  await requireRole('ADMIN');
  const logs = await db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { user: { select: { email: true } } } });
  return (<><PageTitle title="Auditoría" sub="Últimos 100 eventos (accesos y operaciones)." />
    <div className="card overflow-x-auto p-0"><table className="w-full text-left text-xs"><thead className="bg-mist text-slate-500"><tr><th className="p-3">Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>IP</th></tr></thead>
      <tbody>{logs.map((l) => <tr key={l.id} className="border-t"><td className="p-3">{fmtDateTime(l.createdAt)}</td><td>{l.user?.email ?? '—'}</td><td className="font-mono">{l.action}</td><td>{l.entity} {l.entityId?.slice(0, 8)}</td><td>{l.ip}</td></tr>)}</tbody></table></div></>);
}
