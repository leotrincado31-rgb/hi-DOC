// Freno de seguridad: no preparar Hi Doc encima de la base de otra aplicación (db push podría borrar tablas).
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const t = (await db.$queryRaw`SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`).map((r) => r.table_name);
await db.$disconnect();
if (t.length && !(t.includes('Doctor') && t.includes('Appointment'))) {
  console.error(`Esta base ya tiene tablas de otra aplicación (${t.slice(0, 5).join(', ')}). Creá un proyecto de base de datos NUEVO para Hi Doc.`);
  process.exit(1);
}
