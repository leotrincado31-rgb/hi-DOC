// CSP: sin scripts de terceros. 'unsafe-inline' en script/style lo exige Next.js (hidratación); mapas Leaflet usan tiles de OSM.
const csp = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"),
  "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
  "media-src 'self' blob:", "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
].join('; ');
const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(self)' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];
export default {
  poweredByHeader: false,
  env: { NEXT_PUBLIC_MAX_UPLOAD_MB: process.env.VERCEL ? '4' : '15' },
  experimental: { serverActions: { bodySizeLimit: '16mb' } }, // por defecto Next corta en 1 MB
  serverExternalPackages: ['@prisma/client', 'bcryptjs'],
  async headers() { return [{ source: '/(.*)', headers: securityHeaders }]; },
};
