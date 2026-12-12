-- Runs on every start; safe to re-run.

CREATE TABLE IF NOT EXISTS staff (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('owner', 'cashier')),
  pin_hash    TEXT NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  name_ar     TEXT,
  price       NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  earns_stamp BOOLEAN NOT NULL DEFAULT TRUE,
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  sort        INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
  id          SERIAL PRIMARY KEY,
  phone       TEXT NOT NULL UNIQUE,          -- E.164, e.g. +9665XXXXXXXX
  name        TEXT,
  stamps      INT NOT NULL DEFAULT 0,        -- progress toward next reward
  opted_in    BOOLEAN NOT NULL DEFAULT FALSE,-- true once they message us
  last_inbound_at TIMESTAMPTZ,               -- opens WhatsApp 24h window
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sales (
  id             SERIAL PRIMARY KEY,
  customer_id    INT REFERENCES customers(id),
  staff_id       INT REFERENCES staff(id),
  subtotal       NUMERIC(10,2) NOT NULL,
  discount       NUMERIC(10,2) NOT NULL DEFAULT 0,
  total          NUMERIC(10,2) NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash','card','free')),
  plate          TEXT,
  reward_id      INT,
  idempotency_key TEXT UNIQUE,               -- stops double-submit from a double tap
  stamp_earned   BOOLEAN NOT NULL DEFAULT FALSE,
  voided_at      TIMESTAMPTZ,
  voided_by      INT REFERENCES staff(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sales_created_idx ON sales (created_at);

CREATE TABLE IF NOT EXISTS sale_items (
  id         SERIAL PRIMARY KEY,
  sale_id    INT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  service_id INT REFERENCES services(id),
  name       TEXT NOT NULL,
  price      NUMERIC(10,2) NOT NULL,
  qty        INT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS rewards (
  id          SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id),
  code        TEXT NOT NULL UNIQUE,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','redeemed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  redeemed_at TIMESTAMPTZ,
  sale_id     INT
);

CREATE TABLE IF NOT EXISTS checkins (
  id          SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id),
  status      TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','served','dismissed')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id          SERIAL PRIMARY KEY,
  customer_id INT REFERENCES customers(id),
  direction   TEXT NOT NULL CHECK (direction IN ('in','out')),
  phone       TEXT NOT NULL,
  body        TEXT,
  status      TEXT,                          -- sent / failed / simulated
  error       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT INTO settings (key, value) VALUES
  ('business_name', 'My Car Wash'),
  ('stamps_required', '6'),
  ('reward_name', 'Free exterior wash'),
  ('reward_value', '30'),
  ('vat_rate', '15'),
  ('prices_include_vat', 'true')
ON CONFLICT (key) DO NOTHING;

-- v2: workers (washers) who don't sign in, linked to sales
ALTER TABLE staff ALTER COLUMN pin_hash DROP NOT NULL;
ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_role_check;
ALTER TABLE staff ADD CONSTRAINT staff_role_check CHECK (role IN ('owner', 'cashier', 'worker'));

ALTER TABLE services ADD COLUMN IF NOT EXISTS duration_min INT NOT NULL DEFAULT 20;

CREATE TABLE IF NOT EXISTS sale_workers (
  sale_id  INT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  staff_id INT NOT NULL REFERENCES staff(id),
  share    NUMERIC(6,4) NOT NULL,   -- 1/number of workers on the car
  PRIMARY KEY (sale_id, staff_id)
);
CREATE INDEX IF NOT EXISTS sale_workers_staff_idx ON sale_workers (staff_id);

INSERT INTO settings (key, value) VALUES ('shift_hours', '10') ON CONFLICT (key) DO NOTHING;

-- v3: commission per car
ALTER TABLE services ADD COLUMN IF NOT EXISTS commission NUMERIC(10,2) NOT NULL DEFAULT 0;
INSERT INTO settings (key, value) VALUES ('commission_split', 'split') ON CONFLICT (key) DO NOTHING;
-- Commission is frozen on each sale line, so changing a service later doesn't rewrite past payouts.
ALTER TABLE sale_items ADD COLUMN IF NOT EXISTS commission NUMERIC(10,2);
UPDATE sale_items i SET commission = coalesce(sv.commission, 0)
FROM services sv WHERE sv.id = i.service_id AND i.commission IS NULL;
