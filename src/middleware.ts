import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const RULES: [string, string[]][] = [
  ['/doctor', ['DOCTOR', 'CLINIC_ADMIN']],
  ['/paciente', ['PATIENT']],
  ['/admin', ['ADMIN', 'SUPPORT']],
];
export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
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
export const config = { matcher: ['/doctor/:path*', '/paciente/:path*', '/admin/:path*'] };
