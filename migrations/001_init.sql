CREATE TABLE sellers (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  seller_id BIGINT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_sessions_seller ON sessions(seller_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE products (
  id BIGSERIAL PRIMARY KEY,
  seller_id BIGINT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  ls_store_id BIGINT,
  ls_product_id BIGINT,
  ls_variant_id BIGINT,
  product_name TEXT,
  variant_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_products_seller ON products(seller_id);
CREATE INDEX idx_products_ls_product ON products(seller_id, ls_product_id);

CREATE TABLE imports (
  id BIGSERIAL PRIMARY KEY,
  seller_id BIGINT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  summary_json TEXT NOT NULL
);

CREATE TABLE import_previews (
  id TEXT PRIMARY KEY,
  seller_id BIGINT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  payload_json TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_import_previews_seller ON import_previews(seller_id);

CREATE TABLE license_keys (
  id BIGSERIAL PRIMARY KEY,
  seller_id BIGINT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
  ls_id BIGINT,
  key TEXT NOT NULL,
  key_lower TEXT NOT NULL,
  activation_limit INTEGER,
  disabled BOOLEAN NOT NULL DEFAULT FALSE,
  expired_flag BOOLEAN NOT NULL DEFAULT FALSE,
  subscription_inactive BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  customer_id BIGINT,
  customer_name TEXT,
  customer_email TEXT,
  order_id BIGINT,
  order_item_id BIGINT,
  store_id BIGINT,
  import_id BIGINT REFERENCES imports(id) ON DELETE SET NULL,
  UNIQUE (seller_id, key_lower)
);

CREATE INDEX idx_keys_seller ON license_keys(seller_id);
CREATE INDEX idx_keys_product ON license_keys(product_id);
CREATE INDEX idx_keys_import ON license_keys(import_id);

CREATE TABLE instances (
  id BIGSERIAL PRIMARY KEY,
  license_key_id BIGINT NOT NULL REFERENCES license_keys(id) ON DELETE CASCADE,
  identifier TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (license_key_id, identifier)
);

CREATE INDEX idx_instances_key ON instances(license_key_id);
CREATE INDEX idx_instances_identifier ON instances(identifier);

CREATE TABLE rate_limits (
  bucket TEXT NOT NULL,
  ip TEXT NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (bucket, ip, window_start)
);

CREATE TABLE api_calls (
  id BIGSERIAL PRIMARY KEY,
  seller_id BIGINT NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_api_calls_seller_time ON api_calls(seller_id, created_at);
