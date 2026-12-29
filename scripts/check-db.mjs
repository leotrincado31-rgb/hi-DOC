// Freno de seguridad: no preparar Hi Doc encima de la base de otra aplicación (db push podría borrar tablas).
import { PrismaClient } from '@prisma/client';
// La versión anterior del sitio puede estar ocupando las conexiones: se espera hasta 5 minutos a que se libere una.
const query = async () => {
  const db = new PrismaClient();
  try { return await db.$queryRaw`SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`; }
  finally { await db.$disconnect(); }
};
let rows;
for (let i = 1; !rows; i++) {
  try { rows = await query(); }
  catch (e) {
    const why = String(e.message).trim().split('\n').pop().replace(/postgres(ql)?:\/\/\S+/g, '[dirección]');
    if (i >= 20) { console.error(`No pude conectarme a la base: ${why}`); process.exit(1); }
    console.log(`Esperando a la base (${i}/20): ${why}`);
    await new Promise((r) => setTimeout(r, 15_000));
  }
}
const t = rows.map((r) => r.table_name);
if (t.length && !(t.includes('Doctor') && t.includes('Appointment'))) {
  console.error(`Esta base ya tiene tablas de otra aplicación (${t.slice(0, 5).join(', ')}). Creá un proyecto de base de datos NUEVO para Hi Doc.`);
  process.exit(1);
}
