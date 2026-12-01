const { Pool } = require('pg');
const { config } = require('./config');

const pool = new Pool({
  connectionString: config.databaseUrl,
  // DB_SSL=false para un Postgres local sin SSL en modo producción
  ssl: (process.env.DB_SSL ?? String(config.isProd)) === 'true' ? { rejectUnauthorized: false } : false,
  max: parseInt(process.env.DB_POOL_MAX || '10', 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  // Ninguna consulta debería tardar más que esto; evita que una query trabada tome el pool
  statement_timeout: 30000,
});

pool.on('error', err => console.error('Error inesperado en el pool de Postgres:', err.message));

// Ejecuta fn dentro de una transacción y libera la conexión siempre
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// ============================================================
// ESQUEMA BASE (idempotente) — todas las tablas con tenant_id
// ============================================================
const BASE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS tenants (
    id            SERIAL PRIMARY KEY,
    nombre        VARCHAR(255) NOT NULL,
    direccion     TEXT,
    telefono      VARCHAR(50),
    email         VARCHAR(255),
    plan          VARCHAR(50) DEFAULT 'free',
    activo        BOOLEAN DEFAULT true,
    created_at    TIMESTAMP DEFAULT NOW(),
    updated_at    TIMESTAMP DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    tenant_id     INT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    nombre        VARCHAR(255) NOT NULL,
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255),
    rol           VARCHAR(50) DEFAULT 'vendedor',
    activo        BOOLEAN DEFAULT true,
    created_at    TIMESTAMP DEFAULT NOW(),
    updated_at    TIMESTAMP DEFAULT NOW(),
    UNIQUE(email)
  );

  CREATE TABLE IF NOT EXISTS custom_marcas (
    id            SERIAL PRIMARY KEY,
    tenant_id     INT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    nombre        VARCHAR(100) NOT NULL,
    UNIQUE(tenant_id, nombre)
  );

  CREATE TABLE IF NOT EXISTS vehicles (
    id              SERIAL PRIMARY KEY,
    tenant_id       INT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    titulo          VARCHAR(255),
    marca           VARCHAR(100),
    modelo          VARCHAR(100),
    anio            INT,
    motor           VARCHAR(100),
    version         VARCHAR(100),
    transmision     VARCHAR(50) DEFAULT 'Manual',
    condicion       VARCHAR(20) DEFAULT 'Usado',
    kilometros      INT,
    fecha_ingreso   DATE,
    fecha_venta     DATE,
    patente         VARCHAR(20),
    chasis          VARCHAR(100),
    nro_motor       VARCHAR(100),
    precio_compra   DECIMAL(15,2),
    precio_venta    DECIMAL(15,2),
    precio_minimo   DECIMAL(15,2),
    descripcion     TEXT,
    anotaciones     TEXT,
    estado          VARCHAR(50) DEFAULT 'Disponible',
    procedencia     VARCHAR(100) DEFAULT 'Compra directa',
    ubicacion       VARCHAR(100) DEFAULT 'Salón principal',
    estado_cubiertas VARCHAR(50) DEFAULT 'Bueno',
    estado_pintura   VARCHAR(50) DEFAULT 'Bueno',
    estado_motor     VARCHAR(50) DEFAULT 'Bueno',
    estado_interior  VARCHAR(50) DEFAULT 'Bueno',
    vendido         BOOLEAN DEFAULT false,
    vendedor        VARCHAR(255),
    cliente_venta_id INT,
    created_at      TIMESTAMP DEFAULT NOW(),
    updated_at      TIMESTAMP DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS vehicle_photos (
    id          SERIAL PRIMARY KEY,
    vehicle_id  INT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    url         TEXT NOT NULL,
    orden       INT DEFAULT 0,
    created_at  TIMESTAMP DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS vehicle_gastos (
    id          SERIAL PRIMARY KEY,
    vehicle_id  INT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    descripcion VARCHAR(255),
    monto       DECIMAL(15,2) NOT NULL DEFAULT 0,
    created_at  TIMESTAMP DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS vehicle_historial (
    id          SERIAL PRIMARY KEY,
    vehicle_id  INT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    fecha       DATE,
    detalle     TEXT,
    created_at  TIMESTAMP DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS clients (
    id          SERIAL PRIMARY KEY,
    tenant_id   INT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    nombre      VARCHAR(255) NOT NULL,
    telefono    VARCHAR(50),
    email       VARCHAR(255),
    dni         VARCHAR(20),
    direccion   TEXT,
    notas       TEXT,
    created_at  TIMESTAMP DEFAULT NOW(),
    updated_at  TIMESTAMP DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS sales (
    id            SERIAL PRIMARY KEY,
    tenant_id     INT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    vehicle_id    INT NOT NULL REFERENCES vehicles(id),
    client_id     INT REFERENCES clients(id),
    precio_final  DECIMAL(15,2),
    fecha         DATE,
    notas         TEXT,
    created_at    TIMESTAMP DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS activity_log (
    id          SERIAL PRIMARY KEY,
    tenant_id   INT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id     INT REFERENCES users(id),
    user_name   VARCHAR(255),
    action      TEXT NOT NULL,
    entity_type VARCHAR(50),
    entity_id   INT,
    created_at  TIMESTAMP DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS publications (
    id            SERIAL PRIMARY KEY,
    tenant_id     INT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    vehicle_id    INT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    plataforma    VARCHAR(50) NOT NULL,
    external_id   VARCHAR(255),
    estado        VARCHAR(50) DEFAULT 'activa',
    fecha         DATE DEFAULT NOW(),
    created_at    TIMESTAMP DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS schema_migrations (
    name        VARCHAR(100) PRIMARY KEY,
    applied_at  TIMESTAMP DEFAULT NOW()
  );
`;

// ============================================================
// MIGRACIONES — se aplican una sola vez y en orden.
// Nunca editar una migración ya publicada: agregar una nueva.
// ============================================================
const MIGRATIONS = [
  {
    name: '001_vehicle_fields_and_mercadolibre',
    sql: `
      ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS vendedor VARCHAR(255);
      ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS cliente_venta_id INT;
      ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS combustible VARCHAR(50);
      ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS puertas INT;
      ALTER TABLE publications ADD COLUMN IF NOT EXISTS permalink TEXT;
      ALTER TABLE publications ADD COLUMN IF NOT EXISTS moneda VARCHAR(10);
      CREATE TABLE IF NOT EXISTS ml_accounts (
        tenant_id     INT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
        ml_user_id    VARCHAR(50) NOT NULL,
        nickname      VARCHAR(255),
        access_token  TEXT NOT NULL,
        refresh_token TEXT,
        expires_at    TIMESTAMP NOT NULL,
        created_at    TIMESTAMP DEFAULT NOW(),
        updated_at    TIMESTAMP DEFAULT NOW()
      );
    `,
  },
  {
    name: '002_auth_security',
    sql: `
      ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP;
      -- Las cuentas que ya existían antes de exigir verificación se consideran verificadas
      UPDATE users SET email_verified = true WHERE password_hash IS NOT NULL;
      UPDATE users u SET email = LOWER(TRIM(u.email))
        WHERE u.email <> LOWER(TRIM(u.email))
          AND NOT EXISTS (SELECT 1 FROM users o WHERE o.id <> u.id AND LOWER(TRIM(o.email)) = LOWER(TRIM(u.email)));

      CREATE TABLE IF NOT EXISTS auth_tokens (
        id          SERIAL PRIMARY KEY,
        user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type        VARCHAR(30) NOT NULL,
        token_hash  CHAR(64) NOT NULL UNIQUE,
        expires_at  TIMESTAMP NOT NULL,
        used_at     TIMESTAMP,
        created_at  TIMESTAMP DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(user_id, type);
    `,
  },
  {
    name: '003_tenant_branding_and_settings',
    sql: `
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS logo TEXT;
      ALTER TABLE tenants ADD COLUMN IF NOT EXISTS settings JSONB NOT NULL DEFAULT '{}'::jsonb;
    `,
  },
  {
    name: '004_vehicle_thumbnails_and_indexes',
    sql: `
      ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS thumb TEXT;
      CREATE INDEX IF NOT EXISTS idx_vehicles_tenant ON vehicles(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_vehicles_estado ON vehicles(tenant_id, estado);
      CREATE INDEX IF NOT EXISTS idx_vehicles_vendido ON vehicles(tenant_id, vendido);
      CREATE INDEX IF NOT EXISTS idx_vehicle_photos_vehicle ON vehicle_photos(vehicle_id, orden);
      CREATE INDEX IF NOT EXISTS idx_vehicle_gastos_vehicle ON vehicle_gastos(vehicle_id);
      CREATE INDEX IF NOT EXISTS idx_vehicle_historial_vehicle ON vehicle_historial(vehicle_id);
      CREATE INDEX IF NOT EXISTS idx_clients_tenant ON clients(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_sales_tenant ON sales(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_sales_client ON sales(client_id);
      CREATE INDEX IF NOT EXISTS idx_sales_vehicle ON sales(vehicle_id);
      CREATE INDEX IF NOT EXISTS idx_activity_tenant ON activity_log(tenant_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_publications_vehicle ON publications(tenant_id, vehicle_id);
    `,
  },
  {
    // Marca de datos de ejemplo: se pueden borrar sin tocar los datos reales
    name: '005_demo_flag',
    sql: `
      ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE clients ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
    `,
  },
];

async function initDB() {
  // Bloqueo para que dos instancias arrancando a la vez no migren en paralelo
  await withTransaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(727274)');
    await client.query(BASE_SCHEMA);
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map(r => r.name));
    for (const m of MIGRATIONS) {
      if (done.has(m.name)) continue;
      await client.query(m.sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [m.name]);
      console.log(`  ↳ migración aplicada: ${m.name}`);
    }
  });

  // Unicidad de email sin distinguir mayúsculas. Si hay duplicados heredados, avisa sin frenar el arranque.
  try {
    await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email))');
  } catch (err) {
    console.warn('⚠️  No se pudo crear el índice único de email (hay emails duplicados que difieren en mayúsculas):', err.message);
  }
  console.log('✅ Base de datos lista');
}

module.exports = { pool, initDB, withTransaction };
