/**
 * En servidores sin estado (Vercel) cada copia abre sus conexiones. El «Session pooler» de Supabase (puerto 5432) admite
 * muy pocas y el sitio se cae; el «Transaction pooler» (6543) las comparte. La preparación de la base sigue usando 5432.
 */
export function runtimeDbUrl(url: string | undefined, serverless: boolean): string | undefined {
  if (!url || !serverless) return url;
  let u: URL;
  try { u = new URL(url); } catch { return url; }
  if (!u.hostname.endsWith('.pooler.supabase.com')) return url;
  if (!u.port || u.port === '5432') u.port = '6543';
  u.searchParams.set('pgbouncer', 'true');
  if (!u.searchParams.has('connection_limit')) u.searchParams.set('connection_limit', '5');
  if (!u.searchParams.has('pool_timeout')) u.searchParams.set('pool_timeout', '20');
  return u.toString();
}
