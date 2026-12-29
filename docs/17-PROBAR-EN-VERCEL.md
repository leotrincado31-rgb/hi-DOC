# Sitio de pruebas gratis: Vercel + Supabase

**Sólo datos ficticios.** El plan gratuito de Vercel es para uso no comercial: antes de cobrar o atender pacientes hay que pasar a un plan pago.

## 1. Base de datos (Supabase)
1. Creá un proyecto **nuevo** (no reutilices el de otra app). Región: São Paulo. Guardá la clave de la base.
2. Botón **Connect** → **Session pooler** → copiá la dirección y reemplazá `[YOUR-PASSWORD]` por la clave.

## 2. Sitio (Vercel)
1. **Add New → Project** → importá `hi-DOC`.
2. Cargá las variables (se puede pegar el bloque entero en el primer campo):
```
HIDOC_PRUEBAS=1
SEED_DEMO=1
PILOT_MODE=1
REQUIRE_ADMIN_2FA=0
DATABASE_URL=
AUTH_SECRET=        # 32 caracteres o más, inventados
DEMO_PASSWORD=      # 12 caracteres o más
LEGAL_NAME=
LEGAL_CUIT=
LEGAL_ADDRESS=
LEGAL_EMAIL=
```
3. **Deploy**.
4. Si el código a probar no está en la rama principal: **Settings → Environments → Production → Branch**, elegí la rama y hacé un push.

## Límites
- Archivos de hasta 4 MB (límite de Vercel). Se guardan en la base de datos; con uso real, configurá `STORAGE_DRIVER=s3`.
- Emails sin configurar: a un médico nuevo se le confirma el email desde Admin → Usuarios.
