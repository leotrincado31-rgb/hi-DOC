import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const RULES: [string, string[]][] = [
  ['/doctor', ['DOCTOR', 'CLINIC_ADMIN']],
  ['/paciente', ['PATIENT']],
  ['/secretaria', ['SECRETARY']],
  ['/admin', ['ADMIN', 'SUPPORT']],
];
export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  // Bytes nulos/de control en la URL: nunca son legítimos y hacen fallar a PostgreSQL (500). Se cortan acá.
  let bad = false;
  try { bad = /[\u0000-\u001f]/.test(decodeURIComponent(path + req.nextUrl.search).replace(/[\n\r\t]/g, '')); } catch { bad = true; } // URL mal codificada
  if (bad) return new NextResponse('Solicitud inválida', { status: 400 });
  const rule = RULES.find(([p]) => path === p || path.startsWith(p + '/'));
  if (!rule) return NextResponse.next();
  const token = req.cookies.get('hidoc_session')?.value;
  try {
    const { payload } = await jwtVerify(token ?? '', new TextEncoder().encode(process.env.AUTH_SECRET ?? ''));
    if (rule[1].includes(payload.role as string)) return NextResponse.next();
    return NextResponse.redirect(new URL('/', req.url));
  } catch {
    return NextResponse.redirect(new URL('/login', req.url));
  }
}
export const config = { matcher: ['/doctor/:path*', '/secretaria/:path*', '/paciente/:path*', '/admin/:path*', '/api/:path*', '/medicos/:path*'] };
