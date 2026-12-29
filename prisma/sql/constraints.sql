-- Restricciones que Prisma no expresa. Se aplican con `npm run db:constraints` (idempotente).
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS appointment_no_overlap;
-- Un médico no puede tener dos turnos activos superpuestos (garantía a nivel BD, a prueba de carreras).
ALTER TABLE "Appointment" ADD CONSTRAINT appointment_no_overlap
  EXCLUDE USING gist ("doctorId" WITH =, tsrange("startsAt","endsAt") WITH &&)
  WHERE (status IN ('SCHEDULED','CONFIRMED','IN_PROGRESS','COMPLETED'));
ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS appointment_valid_range;
ALTER TABLE "Appointment" ADD CONSTRAINT appointment_valid_range CHECK ("endsAt" > "startsAt");

-- Supabase publica el esquema por su API con los roles anon/authenticated. Hi Doc no la usa: se cierra en todas las tablas.
-- La app entra como dueña de las tablas, así que RLS no la afecta. En otras bases esos roles no existen y no hace nada.
DO $$
DECLARE t record;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tableowner = current_user LOOP
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.tablename);
      EXECUTE format('REVOKE ALL ON TABLE %I FROM anon, authenticated', t.tablename);
    END LOOP;
  END IF;
END $$;
