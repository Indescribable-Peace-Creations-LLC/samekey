import { asBool, asNumber, asNumberRequired, sql } from "./db";
import { toCsv } from "./csv";
import { computeStatus } from "./status";
import { toIso8601 } from "./timestamps";

type ProductRow = {
  id: unknown;
  name: string;
  ls_store_id: unknown;
  ls_product_id: unknown;
  ls_variant_id: unknown;
  product_name: string | null;
  variant_name: string | null;
};

type KeyRow = {
  id: unknown;
  product_id: unknown;
  ls_id: unknown;
  key: string;
  activation_limit: unknown;
  disabled: unknown;
  expired_flag: unknown;
  subscription_inactive: unknown;
  expires_at: Date | string | null;
  created_at: Date | string;
  customer_id: unknown;
  customer_name: string | null;
  customer_email: string | null;
  order_id: unknown;
  order_item_id: unknown;
  store_id: unknown;
  instance_count: unknown;
  product_ls_id: unknown;
};

type InstanceRow = {
  license_key_id: unknown;
  ls_id: unknown;
  identifier: string;
  name: string;
  created_at: Date | string;
};

export async function buildExportJson(sellerId: number): Promise<unknown> {
  const products = await sql<ProductRow>(
    `SELECT id, name, ls_store_id, ls_product_id, ls_variant_id, product_name, variant_name
     FROM products WHERE seller_id = $1 ORDER BY id`,
    [sellerId],
  );
  const keys = await sql<KeyRow>(
    `SELECT k.id, k.product_id, k.ls_id, k.key, k.activation_limit, k.disabled, k.expired_flag,
            k.subscription_inactive, k.expires_at, k.created_at, k.customer_id, k.customer_name,
            k.customer_email, k.order_id, k.order_item_id, k.store_id,
            (SELECT COUNT(*) FROM instances i WHERE i.license_key_id = k.id) AS instance_count,
            p.ls_product_id AS product_ls_id
     FROM license_keys k
     LEFT JOIN products p ON p.id = k.product_id
     WHERE k.seller_id = $1
     ORDER BY k.id`,
    [sellerId],
  );
  const instances = await sql<InstanceRow>(
    `SELECT i.license_key_id, k.ls_id, i.identifier, i.name, i.created_at
     FROM instances i
     JOIN license_keys k ON k.id = i.license_key_id
     WHERE k.seller_id = $1
     ORDER BY i.id`,
    [sellerId],
  );

  return {
    format: "samekey-export-v1",
    exported_at: toIso8601(new Date()),
    products: products.map((p) => ({
      id: asNumberRequired(p.id),
      name: p.name,
      ls_store_id: asNumber(p.ls_store_id),
      ls_product_id: asNumber(p.ls_product_id),
      ls_variant_id: asNumber(p.ls_variant_id),
      product_name: p.product_name,
      variant_name: p.variant_name,
    })),
    license_keys: keys.map((k) => ({
      id: asNumberRequired(k.id),
      ls_id: asNumber(k.ls_id),
      product_local_id: asNumber(k.product_id),
      product_id: asNumber(k.product_ls_id),
      key: k.key,
      activation_limit: asNumber(k.activation_limit),
      disabled: asBool(k.disabled),
      status: computeStatus({
        disabled: asBool(k.disabled),
        expiredFlag: asBool(k.expired_flag),
        expiresAt: k.expires_at,
        instanceCount: asNumberRequired(k.instance_count ?? 0),
      }),
      expires_at: toIso8601(k.expires_at),
      created_at: toIso8601(k.created_at),
      customer_id: asNumber(k.customer_id),
      customer_name: k.customer_name,
      customer_email: k.customer_email,
      store_id: asNumber(k.store_id),
      order_id: asNumber(k.order_id),
      order_item_id: asNumber(k.order_item_id),
      subscription_inactive: asBool(k.subscription_inactive),
    })),
    instances: instances.map((i) => ({
      license_key_local_id: asNumberRequired(i.license_key_id),
      license_key_id: asNumber(i.ls_id) ?? asNumberRequired(i.license_key_id),
      identifier: i.identifier,
      name: i.name,
      created_at: toIso8601(i.created_at),
    })),
  };
}

export async function buildKeysCsv(sellerId: number): Promise<string> {
  const data = (await buildExportJson(sellerId)) as {
    license_keys: Array<Record<string, unknown>>;
  };
  const headers = [
    "id",
    "key",
    "activation_limit",
    "disabled",
    "status",
    "expires_at",
    "created_at",
    "user_name",
    "user_email",
    "store_id",
    "customer_id",
    "order_id",
    "order_item_id",
    "product_id",
  ];
  const rows = data.license_keys.map((k) => [
    String(k.ls_id ?? k.id ?? ""),
    String(k.key ?? ""),
    k.activation_limit === null || k.activation_limit === undefined ? "" : String(k.activation_limit),
    k.disabled ? "1" : "0",
    String(k.status ?? ""),
    String(k.expires_at ?? ""),
    String(k.created_at ?? ""),
    String(k.customer_name ?? ""),
    String(k.customer_email ?? ""),
    k.store_id === null || k.store_id === undefined ? "" : String(k.store_id),
    k.customer_id === null || k.customer_id === undefined ? "" : String(k.customer_id),
    k.order_id === null || k.order_id === undefined ? "" : String(k.order_id),
    k.order_item_id === null || k.order_item_id === undefined ? "" : String(k.order_item_id),
    k.product_id === null || k.product_id === undefined ? "" : String(k.product_id),
  ]);
  return toCsv(headers, rows);
}

export async function buildInstancesCsv(sellerId: number): Promise<string> {
  const data = (await buildExportJson(sellerId)) as {
    instances: Array<Record<string, unknown>>;
  };
  const headers = ["license_key_id", "identifier", "name", "created_at"];
  const rows = data.instances.map((i) => [
    String(i.license_key_id ?? ""),
    String(i.identifier ?? ""),
    String(i.name ?? ""),
    String(i.created_at ?? ""),
  ]);
  return toCsv(headers, rows);
}
