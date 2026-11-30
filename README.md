# CheckCar — SaaS de gestión para concesionarios

Sistema multi-concesionario (multi-tenant) para administrar stock, ventas, clientes y financiación,
con IA (Claude) e integración con MercadoLibre.

## Arquitectura

```
backend/   API REST — Node.js 20 + Express + PostgreSQL
  src/server.js            arranque, seguridad (helmet, CORS, rate limit), errores
  src/config.js            validación de variables de entorno
  src/database.js          esquema + migraciones versionadas (schema_migrations)
  src/middleware/          auth (JWT + verificación en base por request), rate limits
  src/lib/                 validación HTTP, seguridad (tokens, contraseñas, emails)
  src/services/            email (Resend/SMTP), Claude, MercadoLibre
  src/routes/              auth, users, tenant, vehicles, clients, sales, activity, ml, ai
frontend/  React 18 + Vite + React Router (SPA)
  src/styles.css           sistema de diseño con modo claro/oscuro (variables CSS)
  src/context/             sesión, tema, datos, avisos y confirmaciones
  src/components/          UI, layout, vehículos, IA, MercadoLibre
  src/pages/               pantallas (auth, catálogo, ventas, herramientas, configuración)
```

Deploy actual: frontend en **Vercel** (`frontend/vercel.json`), backend + Postgres en **Render** (`render.yaml`).

## Desarrollo local

```bash
# Backend
cd backend && cp .env.example .env   # completar DATABASE_URL (y lo demás si lo vas a usar)
npm install && npm run dev            # http://localhost:3001

# Frontend
cd frontend && npm install
VITE_API_URL=http://localhost:3001/api npm run dev   # http://localhost:5173
```

Sin proveedor de email configurado, en desarrollo los emails (confirmación, recuperación, invitación)
se imprimen en la consola del backend con el enlace para abrirlos.

## Variables de entorno (backend)

| Variable | Obligatoria | Para qué |
|---|---|---|
| `DATABASE_URL` | Sí | Conexión a PostgreSQL |
| `JWT_SECRET` | Sí en producción | Firma de sesiones (mín. 32 caracteres aleatorios) |
| `FRONTEND_URL` | Sí | Orígenes permitidos por CORS (separados por coma) |
| `APP_URL` | Recomendada | URL del frontend para los enlaces de los emails |
| `RESEND_API_KEY` o `SMTP_*` | Recomendada | Envío de emails. Sin proveedor funciona en *modo sin email*: el registro activa la cuenta al momento y el administrador comparte enlaces de invitación y de acceso desde Configuración → Usuarios |
| `EMAIL_FROM` | Con proveedor | Remitente (dominio verificado en Resend, o la misma cuenta de Gmail si usás SMTP de Gmail) |
| `ANTHROPIC_API_KEY` | Para IA | Funciones de IA |
| `ML_CLIENT_ID`, `ML_CLIENT_SECRET`, `ML_REDIRECT_URI` | Para MercadoLibre | OAuth con MercadoLibre |

Ver `backend/.env.example` para el detalle y los opcionales.

## Seguridad

- Aislamiento por concesionario: el `tenant_id` sale siempre de la base, nunca del cliente; todas las consultas lo filtran.
- Sesión JWT con versión: cambiar o restablecer la contraseña, desactivar un usuario o "cerrar todas las sesiones" invalida los tokens anteriores al instante.
- Registro con confirmación por email; contraseñas de mín. 8 caracteres con letras y números, sin contraseñas comunes ni filtradas (Have I Been Pwned por k-anonimato); emails con dominio real y sin servicios descartables.
- Tokens de un solo uso (confirmación 48 h, recuperación 1 h, invitación 7 días), guardados como hash SHA-256.
- Límites de pedidos: login por cuenta e IP, registro, emails y API general.
- Roles: administrador (usuarios, configuración, eliminar) y vendedor.
- Validación de todos los datos en el servidor; imágenes solo PNG/JPG/WEBP (nunca SVG); límites de tamaño por ruta.
- Cabeceras de seguridad (helmet en la API; CSP y demás en `vercel.json`); documentos imprimibles con todo el contenido escapado.

## Funcionalidades

- Catálogo con fotos (comprimidas en el navegador), gastos, historial, rentabilidad y alertas de stock estancado.
- Vendidos, reportes de ventas, ranking de vendedores, clientes, registro de actividad. Exportación a Excel (CSV) y PDF.
- Logo del concesionario (visible para todo el equipo y en los PDF).
- Simulador de financiación: elige el vehículo del catálogo y precarga TNA, cuotas, anticipo, quebranto, prenda, gastos e IVA definidos por el administrador; calcula CFTNA/CFTEA (TIR) y cronograma francés.
- Cotizador (con precios reales de MercadoLibre), calculadora de patentes y de transferencia.
- IA: lectura de cédula/título, redacción de avisos, sugerencia de precio y asistente sobre los datos del concesionario.
- MercadoLibre: publicar, pausar, finalizar y sincronizar precio/venta automáticamente.
- Modo claro, oscuro o según el sistema.
