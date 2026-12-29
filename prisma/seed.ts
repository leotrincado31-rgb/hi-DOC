import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const db = new PrismaClient();

const SPECIALTIES = ['Clínica médica','Cardiología','Pediatría','Dermatología','Ginecología','Traumatología','Neurología','Psiquiatría','Oftalmología','Endocrinología','Neumonología','Gastroenterología','Otorrinolaringología','Urología'];
const INSURERS: [string, string][] = [['OSDE','PREPAGA'],['Swiss Medical','PREPAGA'],['Galeno','PREPAGA'],['Medifé','PREPAGA'],['PAMI','OBRA_SOCIAL'],['OSECAC','OBRA_SOCIAL'],['IOMA','OBRA_SOCIAL'],['Obra Social Provincia','OBRA_SOCIAL']];
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

async function main() {
  await db.country.upsert({ where: { code: 'AR' }, update: {}, create: { code: 'AR', name: 'Argentina', currency: 'ARS', dataRegion: 'sa-east' } });
  for (const n of SPECIALTIES) await db.specialty.upsert({ where: { slug: slug(n) }, update: {}, create: { name: n, slug: slug(n) } });
  for (const [name, kind] of INSURERS) await db.insuranceProvider.upsert({ where: { name }, update: {}, create: { name, kind } });
  // Planes: precios y límites editables desde /admin/planes (no hardcodeados en la lógica)
  const plans = [
    { code: 'FREE', name: 'HI DOC! Free', priceMonthly: 0, limits: { aiEnabled: false, storageMb: 500, videoMinutesMonthly: 300, maxDocsPerMonth: 100 } },
    { code: 'PREMIUM', name: 'HI DOC! Premium', priceMonthly: 29900, limits: { aiEnabled: true, storageMb: 20000, videoMinutesMonthly: 6000, maxDocsPerMonth: 5000 } },
    { code: 'CLINIC', name: 'HI DOC! Clínicas', audience: 'CLINIC', priceMonthly: 24900, limits: { aiEnabled: true, storageMb: 100000, videoMinutesMonthly: 30000, maxDocsPerMonth: 50000, perDoctor: true } },
  ];
  for (const p of plans) await db.plan.upsert({ where: { code: p.code }, update: {}, create: p });

  if (process.env.SEED_DEMO !== '1') return console.log('Catálogos cargados (sin datos demo).');
  // En un sitio publicado la clave de las cuentas demo la elige quien despliega (DEMO_PASSWORD)
  // y se cambia editando esa variable y volviendo a desplegar.
  const pass = await bcrypt.hash(process.env.DEMO_PASSWORD || 'Demo-HiDoc-2026', 10);
  const mk = (email: string, role: 'ADMIN' | 'DOCTOR' | 'PATIENT', firstName: string, lastName: string) =>
    db.user.upsert({ where: { email }, update: process.env.DEMO_PASSWORD ? { passwordHash: pass } : {}, create: { email, role, firstName, lastName, passwordHash: pass, emailVerified: true } });
  await mk('admin@hidoc.demo', 'ADMIN', 'Admin', 'HI DOC');
  const free = (await db.plan.findUnique({ where: { code: 'FREE' } }))!;
  const prem = (await db.plan.findUnique({ where: { code: 'PREMIUM' } }))!;
  const ins = await db.insuranceProvider.findMany();

  const docs = [
    ['Lucía','Fernández','cardiologia','Buenos Aires',-34.5997,-58.3819,'Av. Santa Fe 1850',25000,'BOTH','VERIFIED',prem.id],
    ['Martín','Giménez','clinica-medica','Buenos Aires',-34.6037,-58.4005,'Av. Corrientes 3200',18000,'BOTH','VERIFIED',free.id],
    ['Carolina','Ríos','pediatria','Córdoba',-31.4201,-64.1888,'Obispo Trejo 450',20000,'IN_PERSON','VERIFIED',free.id],
    ['Andrés','Molina','dermatologia','Rosario',-32.9442,-60.6505,'Córdoba 1200',22000,'BOTH','PENDING',free.id],
    ['Sofía','Paz','psiquiatria','Mendoza',-32.8895,-68.8458,'San Martín 980',26000,'VIRTUAL','VERIFIED',prem.id],
    ['Julián','Acosta','traumatologia','Buenos Aires',-34.5880,-58.4300,'Av. Cabildo 2100',23000,'IN_PERSON','UNVERIFIED',free.id],
  ] as const;
  for (const [fn, ln, spec, city, lat, lng, addr, fee, modality, ver, planId] of docs) {
    const u = await mk(`${slug(fn)}.${slug(ln)}@hidoc.demo`, 'DOCTOR', fn, ln);
    if (await db.doctor.findUnique({ where: { userId: u.id } })) continue;
    const s = (await db.specialty.findUnique({ where: { slug: spec } }))!;
    const d = await db.doctor.create({ data: {
      userId: u.id, slug: `dr-${slug(fn)}-${slug(ln)}`, licenseNumber: `MN ${10000 + Math.floor(Math.random() * 89999)}`, licenseJurisdiction: 'Argentina',
      bio: `Perfil de demostración. Atención centrada en el paciente en ${s.name.toLowerCase()}.`, university: 'Universidad de Buenos Aires', degree: 'Médico/a',
      modality, consultationFee: fee, verification: ver, verifiedAt: ver === 'VERIFIED' ? new Date() : null, planId,
      specialties: { create: { specialtyId: s.id, isPrimary: true } },
      insurances: { create: ins.slice(0, 4).map((i) => ({ insuranceId: i.id })) },
      locations: { create: { name: 'Consultorio', address: addr, city, province: city, lat, lng } },
      educations: { create: [{ kind: 'POSGRADO', title: `Especialista en ${s.name}`, institution: 'Hospital de Clínicas', year: 2015 }] },
      availability: { create: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startMin: 9 * 60, endMin: 13 * 60, type: modality === 'VIRTUAL' ? 'VIRTUAL' as const : 'IN_PERSON' as const })) },
    } });
    await db.subscription.create({ data: { doctorId: d.id, planId } });
  }
  const pu = await mk('paciente@hidoc.demo', 'PATIENT', 'Paula', 'Demo');
  await db.patient.upsert({ where: { userId: pu.id }, update: {}, create: { userId: pu.id, city: 'Buenos Aires', sex: 'F', birthDate: new Date('1988-04-12') } });
  // Demo: teléfono y aceptación vigente de textos legales (si no, los gates de reserva/legales bloquearían las cuentas de prueba)
  const { LEGAL_VERSION } = await import('../src/modules/legal/documents');
  const need: Record<string, ('TERMS' | 'HEALTH_DATA' | 'DOCTOR_CONTRACT' | 'DOCTOR_DECLARATION')[]> = { PATIENT: ['TERMS', 'HEALTH_DATA'], DOCTOR: ['DOCTOR_CONTRACT', 'DOCTOR_DECLARATION'] };
  for (const u of await db.user.findMany({ where: { email: { endsWith: '@hidoc.demo' } } })) {
    if (!u.phone) await db.user.update({ where: { id: u.id }, data: { phone: '+541155550000' } });
    for (const type of need[u.role] ?? []) if (!(await db.consent.findFirst({ where: { userId: u.id, type, version: LEGAL_VERSION } })))
      await db.consent.create({ data: { userId: u.id, type, version: LEGAL_VERSION, granted: true } });
  }
  console.log(`Demo listo. Cuentas (clave ${process.env.DEMO_PASSWORD ? 'de DEMO_PASSWORD' : 'Demo-HiDoc-2026'}): admin@hidoc.demo · paciente@hidoc.demo · lucia.fernandez@hidoc.demo`);
}
main().finally(() => db.$disconnect());
