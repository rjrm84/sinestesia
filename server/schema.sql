-- Esquema D1 del servidor de Sinestesia. Aplicar con:
--   npx wrangler d1 execute sinestesia --remote --file=schema.sql   (producción)
--   npx wrangler d1 execute sinestesia --local  --file=schema.sql   (desarrollo)

-- Galería pública: una fila por creación publicada; la imagen vive en R2 (clave g/<id>.jpg)
CREATE TABLE IF NOT EXISTS gallery (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  title     TEXT    NOT NULL,
  mode      TEXT    NOT NULL,            -- emocion | musica | cuadro | vivo
  url       TEXT    NOT NULL DEFAULT '', -- enlace del reto (solo orígenes permitidos)
  emotion   TEXT    NOT NULL DEFAULT '',
  movement  TEXT    NOT NULL DEFAULT '',
  image_key TEXT    NOT NULL,            -- 'pending' hasta que la imagen se sube
  likes     INTEGER NOT NULL DEFAULT 0,
  reports   INTEGER NOT NULL DEFAULT 0,
  hidden    INTEGER NOT NULL DEFAULT 0,  -- 1 = oculta (3 denuncias o moderación manual)
  created   TEXT    NOT NULL             -- ISO 8601, p. ej. 2026-12-05T10:00:00.000Z
);
CREATE INDEX IF NOT EXISTS gallery_visible ON gallery (hidden, id DESC);

-- Un voto (me gusta o denuncia) por persona y obra; who = hash salado de la IP
CREATE TABLE IF NOT EXISTS votes (
  item INTEGER NOT NULL,
  who  TEXT    NOT NULL,
  kind TEXT    NOT NULL,                 -- like | report
  PRIMARY KEY (item, who, kind)
);

-- Contadores diarios para las cuotas (IA y publicaciones)
CREATE TABLE IF NOT EXISTS usage (
  day  TEXT    NOT NULL,                 -- YYYY-MM-DD (UTC)
  who  TEXT    NOT NULL,                 -- ip:<hash> | pro:<prefijo de licencia>
  kind TEXT    NOT NULL,                 -- ai | publish
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, who, kind)
);

-- Licencias Pro emitidas tras un pago de Stripe
CREATE TABLE IF NOT EXISTS licenses (
  token      TEXT    PRIMARY KEY,        -- 48 caracteres hexadecimales aleatorios
  session_id TEXT    NOT NULL UNIQUE,    -- sesión de Stripe Checkout (cs_…)
  customer   TEXT    NOT NULL DEFAULT '',-- cliente de Stripe (cus_…)
  active     INTEGER NOT NULL DEFAULT 1,
  created    TEXT    NOT NULL,           -- ISO 8601
  updated    INTEGER NOT NULL DEFAULT 0  -- marca de tiempo (Stripe) del último evento aplicado
);
CREATE INDEX IF NOT EXISTS licenses_customer ON licenses (customer);
