/**
 * Escaneo de seguridad propio contra una instancia en ejecución (NO reemplaza un pentest externo).
 * Uso: BASE_URL=http://localhost:3200 NODE_PATH=$(npm root -g) node scripts/security-scan.cjs
 * Requiere datos demo (npm run db:seed con SEED_DEMO=1) y Playwright. Usa sólo cuentas/datos ficticios.
 */
const { chromium, request } = require('playwright'); const { execSync } = require('child_process');
const B = process.env.BASE_URL || 'http://localhost:3200'; const DB = process.env.DATABASE_URL || 'postgresql://hidoc:hidoc@localhost:5432/hidoc';
const sql = (q) => execSync(`psql "${DB}" -tA`, { input: q }).toString().trim(); const PW = 'Demo-HiDoc-2026';
let fails = 0; const t = (ok, name, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  → ' + extra : ''}`); };
const denied = (s) => [401, 403, 404, 307, 302].includes(s);
async function session(br, email) { const ctx = await br.newContext(); const p = await ctx.newPage(); await p.goto(B + '/login'); await p.fill('#email', email); await p.fill('#password', PW); await p.click('button.btn-primary'); await p.waitForLoadState('networkidle'); return ctx; }
(async () => {
  const patientId = sql(`select p.id from "Patient" p join "User" u on u.id=p."userId" where u.email='paciente@hidoc.demo'`);
  const docId = sql(`select id from "MedicalDocument" where "patientId"='${patientId}' limit 1`), genId = sql(`select id from "GeneratedDocument" limit 1`), encId = sql(`select id from "Encounter" limit 1`), apptId = sql(`select id from "Appointment" where type='VIRTUAL' limit 1`);
  const anon = await request.newContext({ baseURL: B, maxRedirects: 0 });
  console.log('== A. Sin sesión: ningún dato debe salir');
  for (const [m, u] of [['GET', `/api/documents/${docId}`], ['GET', `/api/hc/${patientId}`], ['GET', `/api/generated/${genId}`], ['GET', `/api/call/${apptId}/state`], ['POST', `/api/ai/${encId}/analyze`], ['POST', `/api/call/${apptId}/chat`], ['GET', '/api/credentials/x'], ['GET', '/doctor'], ['GET', '/paciente'], ['GET', '/admin'], ['GET', '/admin/auditoria']]) {
    const r = await anon.fetch(u, { method: m, data: m === 'POST' ? '{}' : undefined, headers: m === 'POST' ? { 'content-type': 'application/json' } : {} }); t(denied(r.status()), `${m} ${u.replace(/[a-z0-9]{20,}/g, ':id')}`, String(r.status())); }
  console.log('== B. Cron y webhooks sin credenciales');
  for (const u of ['/api/cron/reminders', '/api/cron/billing']) { const r = await anon.get(u); t(r.status() === 401, `GET ${u} sin secreto`, String(r.status())); const r2 = await anon.get(u, { headers: { authorization: 'Bearer incorrecto' } }); t(r2.status() === 401, `GET ${u} secreto falso`, String(r2.status())); }
  t((await anon.post('/api/billing/webhook/simulator', { data: '{"eventId":"x","type":"PAYMENT_SUCCEEDED"}' })).status() !== 200, 'webhook de pagos sin firma no se acepta');
  console.log('== C. Cabeceras y cookies');
  const h = (await anon.get('/login')).headers(); for (const k of ['content-security-policy', 'x-frame-options', 'x-content-type-options', 'strict-transport-security', 'referrer-policy']) t(!!h[k], `cabecera ${k}`); t(!h['x-powered-by'], 'sin X-Powered-By');
  const br = await chromium.launch(); const sess = {};
  for (const [k, e] of [['pac', 'paciente@hidoc.demo'], ['lucia', 'lucia.fernandez@hidoc.demo'], ['martin', 'martin.gimenez@hidoc.demo']]) sess[k] = await session(br, e);
  const ck = (await sess.pac.cookies()).find((c) => c.name === 'hidoc_session'); t(ck && ck.httpOnly && ck.sameSite === 'Lax', 'cookie de sesión HttpOnly + SameSite=Lax', `Secure=${ck && ck.secure} (true sólo en producción)`);
  console.log('== D. Aislamiento entre usuarios (IDOR)');
  const martinNoGrant = sql(`select count(*) from "PatientAccessGrant" g join "Doctor" d on d.id=g."doctorId" join "User" u on u.id=d."userId" where u.email='martin.gimenez@hidoc.demo' and g."patientId"='${patientId}' and g."revokedAt" is null`) === '0';
  if (martinNoGrant) for (const u of [`/api/hc/${patientId}`, `/api/documents/${docId}`]) { const r = await sess.martin.request.get(B + u, { maxRedirects: 0 }); t(denied(r.status()), `médico SIN autorización no accede a ${u.split('/')[2]} del paciente`, String(r.status())); }
  else console.log('SKIP  martin tiene autorización vigente en la BD actual');
  const own = await sess.pac.request.get(B + `/api/hc/${patientId}`); t(own.status() === 200, 'el paciente sí accede a su propia HC', String(own.status()));
  const rp = await sess.pac.request.get(B + `/api/ai/${encId}/transcript`, { maxRedirects: 0 }); t(denied(rp.status()) || rp.status() === 405, 'paciente no accede a rutas de IA del médico', String(rp.status()));
  for (const u of ['/doctor', '/admin', '/admin/auditoria']) { const r = await sess.pac.request.get(B + u, { maxRedirects: 0 }); t(denied(r.status()), `paciente no entra a ${u}`, String(r.status())); }
  for (const u of ['/admin', '/admin/planes', '/admin/suscripciones']) { const r = await sess.lucia.request.get(B + u, { maxRedirects: 0 }); t(denied(r.status()), `médico no entra a ${u}`, String(r.status())); }
  console.log('== E. CSRF / origen');
  const evil = await sess.lucia.request.post(B + `/api/call/${apptId}/chat`, { headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, data: '{"body":"x"}', maxRedirects: 0 }); t(evil.status() === 403, 'POST con Origin ajeno rechazado', String(evil.status()));
  console.log('== F. Inyección / XSS / errores');
  const ctx = await br.newContext(); const pp = await ctx.newPage(); const errs = []; pp.on('pageerror', (e) => errs.push(e.message)); let dialog = false; pp.on('dialog', (d) => { dialog = true; d.dismiss(); });
  for (const payload of [`<script>alert(1)</script>`, `"><img src=x onerror=alert(1)>`, `' OR 1=1 --`, `'; DROP TABLE "User"; --`, '../../etc/passwd', '%00']) {
    for (const q of ['q', 'specialty', 'city', 'name', 'insurance']) { const r = await pp.goto(`${B}/medicos?${q}=${encodeURIComponent(payload)}`); if (r.status() >= 500) t(false, `500 con ${q}=${payload}`); }
    const html = await pp.content(); t(!html.includes(payload.replace(/&/g, '&amp;')) || !/[<]script>alert/.test(html), `payload no se refleja sin escapar: ${payload.slice(0, 22)}`);
  }
  t(!dialog, 'ningún alert() ejecutado'); t(sql(`select count(*) from "User"`) !== '0', 'tabla User intacta tras payloads SQL');
  for (const u of ['/api/documents/..%2F..%2Fetc%2Fpasswd', '/api/documents/%00', `/api/hc/'%20OR%201=1--`]) { const r = await sess.pac.request.get(B + u, { maxRedirects: 0 }); t(r.status() < 500 && r.status() !== 200, `ruta maliciosa ${u.slice(0, 40)}`, String(r.status())); }
  console.log('== G. Autenticación');
  const bad = await br.newContext(); const bp = await bad.newPage(); const msgs = [];
  for (const email of ['scan.noexiste@example.com', 'lucia.fernandez@hidoc.demo']) { await bp.goto(B + '/login'); await bp.fill('#email', email); await bp.fill('#password', 'incorrecta-123'); await bp.click('button.btn-primary'); await bp.waitForSelector('form [role=alert]'); msgs.push((await bp.textContent('form [role=alert]')).trim()); }
  t(msgs[0] === msgs[1], 'login no revela si el email existe', msgs[0]);
  const flood = `scan.flood${Date.now()}@example.com`; let blocked = false;
  for (let i = 0; i < 12 && !blocked; i++) { await bp.goto(B + '/login'); await bp.fill('#email', flood); await bp.fill('#password', 'x' + i); await bp.click('button.btn-primary'); await bp.waitForSelector('form [role=alert]'); blocked = /Demasiados/.test(await bp.textContent('form [role=alert]')); }
  t(blocked, 'fuerza bruta: se bloquea tras varios intentos');
  await br.close(); console.log(fails ? `\n${fails} HALLAZGO(S)` : '\nSin hallazgos en este alcance'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
