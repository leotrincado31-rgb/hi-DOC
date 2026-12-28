# 10 · Cómo probar HI DOC! (dos caminos)

## A) En tu computadora (5 minutos, sin costo)
Necesitás [Docker Desktop](https://www.docker.com/products/docker-desktop/) instalado.
```bash
git clone https://github.com/leotrincado31-rgb/hi-DOC.git && cd hi-DOC
git checkout claude/practical-noether-3w5s9k
docker compose up --build
```
Cuando diga `Ready`, abrí **http://localhost:3000**. Se cargan datos **de demostración** (clave de todas las cuentas: `Demo-HiDoc-2026`):

| Rol | Usuario |
|---|---|
| Médica (Premium) | lucia.fernandez@hidoc.demo |
| Médico (Free) | martin.gimenez@hidoc.demo |
| Paciente | paciente@hidoc.demo |
| Admin | admin@hidoc.demo |

Para probar de cero: `docker compose down -v` borra todo. Es sólo para pruebas locales (claves de ejemplo, pagos simulados, sin email real).

## B) Online, para que prueben tus colegas (≈30 min, con costo del hosting)
Elegí un proveedor con Docker + PostgreSQL. El repo trae un **blueprint para Render** de pago (`render-produccion.yaml`; escribilo en «Blueprint Path»). El `render.yaml` es un sitio gratuito sólo para datos ficticios.
1. Creá cuenta en Render → *New → Blueprint* → conectá el repo `hi-DOC` (rama `claude/practical-noether-3w5s9k` o la que uses).
2. Completá las variables que pide:
   - `FIELD_ENCRYPTION_KEYS` = `2026a:` + salida de `openssl rand -hex 32`. **Guardá una copia en un lugar seguro: si se pierde, las historias clínicas cifradas no se pueden recuperar.**
   - `APP_URL` = la URL que te asigne Render (https://…onrender.com).
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` (12+ caracteres, letras y números): tu usuario administrador.
3. Al arrancar, la app prepara sola la base, carga los catálogos y crea tu admin (`scripts/start.sh`). No carga datos demo.
4. Entrá a `https://…/login` con tu admin y comprobá `https://…/api/health`.

Detalle completo, otras plataformas y variables opcionales: `09-DESPLIEGUE.md`.

### Sin proveedor de email (lo normal en un piloto chico)
Mientras no configures `RESEND_API_KEY`, no se envían correos. Los médicos necesitan email confirmado para publicar su perfil, así que:
**Admin → Usuarios → «Confirmar a mano»** (queda en auditoría). Después **Admin → Verificaciones** para aprobar la matrícula.

### Flujo sugerido para el piloto con colegas
1. Cada colega se registra como médico (`/registro`), completa perfil, horarios y sube su matrícula.
2. Vos (admin) confirmás su email y verificás la matrícula.
3. Un colega (o su familiar) se registra como paciente y reserva un turno → consulta → HC → (Premium) IA.
4. Las sugerencias llegan a **Admin → Sugerencias**.

### Qué sigue siendo simulado
Pagos (simulador, rotulado como tal) y envío de correos (hasta configurar Resend). La IA necesita que cada médico cargue su propia clave (BYOK) en *IA y audio*; sin clave usa el motor de reglas.
