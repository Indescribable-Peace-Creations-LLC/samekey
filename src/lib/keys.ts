import { asBool, asNumber, asNumberRequired, sql } from "./db";
import { computeStatus } from "./status";
import { toIso8601 } from "./timestamps";

export type KeyListItem = {
  id: number;
  key: string;
  keyShort: string;
  customerEmail: string | null;
  customerName: string | null;
  productId: number | null;
  productName: string | null;
  activationLimit: number | null;
  activationUsage: number;
  expiresAt: string | null;
  status: string;
  disabled: boolean;
  subscriptionInactive: boolean;
};

function shortKey(key: string): string {
  return key.length <= 12 ? key : `…${key.slice(-12)}`;
}

export async function listKeys(opts: {
  sellerId: number;
  q?: string;
  productId?: number | null;
  status?: string | null;
  importId?: number | null;
  page: number;
  pageSize?: number;
}): Promise<{ keys: KeyListItem[]; total: number; page: number; pageSize: number }> {
  const pageSize = opts.pageSize ?? 25;
  const page = Math.max(1, opts.page);
  const params: unknown[] = [opts.sellerId];
  const where = ["k.seller_id = $1"];
  if (opts.q && opts.q.trim()) {
    params.push(`%${opts.q.trim().toLowerCase()}%`);
    where.push(
      `(k.key_lower LIKE $${params.length} OR lower(coalesce(k.customer_email, '')) LIKE $${params.length} OR lower(coalesce(k.customer_name, '')) LIKE $${params.length})`,
    );
  }
  if (opts.productId) {
    params.push(opts.productId);
    where.push(`k.product_id = $${params.length}`);
  }
  if (opts.importId) {
    params.push(opts.importId);
    where.push(`k.import_id = $${params.length}`);
  }

  const rows = await sql<Record<string, unknown>>(
    `SELECT k.id, k.key, k.customer_email, k.customer_name, k.product_id, p.name AS product_name,
            k.activation_limit, k.expires_at, k.disabled, k.expired_flag, k.subscription_inactive,
            (SELECT COUNT(*) FROM instances i WHERE i.license_key_id = k.id) AS instance_count
     FROM license_keys k
     LEFT JOIN products p ON p.id = k.product_id
     WHERE ${where.join(" AND ")}
     ORDER BY k.id DESC`,
    params,
  );

  const mapped = rows.map((row) => {
    const usage = asNumberRequired(row.instance_count ?? 0);
    const status = computeStatus({
      disabled: asBool(row.disabled),
      expiredFlag: asBool(row.expired_flag),
      expiresAt: (row.expires_at as Date | string | null) ?? null,
      instanceCount: usage,
    });
    return {
      id: asNumberRequired(row.id),
      key: String(row.key),
      keyShort: shortKey(String(row.key)),
      customerEmail: (row.customer_email as string | null) ?? null,
      customerName: (row.customer_name as string | null) ?? null,
      productId: asNumber(row.product_id),
      productName: (row.product_name as string | null) ?? null,
      activationLimit: asNumber(row.activation_limit),
      activationUsage: usage,
      expiresAt: toIso8601((row.expires_at as Date | string | null) ?? null),
      status,
      disabled: asBool(row.disabled),
      subscriptionInactive: asBool(row.subscription_inactive),
    } satisfies KeyListItem;
  });

  const filtered = opts.status ? mapped.filter((k) => k.status === opts.status) : mapped;
  const total = filtered.length;
  const start = (page - 1) * pageSize;
  return { keys: filtered.slice(start, start + pageSize), total, page, pageSize };
}

export async function getKeyDetail(sellerId: number, keyId: number) {
  const rows = await sql<Record<string, unknown>>(
    `SELECT k.*, p.name AS product_name, p.product_name AS ls_product_name, p.variant_name,
            (SELECT COUNT(*) FROM instances i WHERE i.license_key_id = k.id) AS instance_count
     FROM license_keys k
     LEFT JOIN products p ON p.id = k.product_id
     WHERE k.seller_id = $1 AND k.id = $2`,
    [sellerId, keyId],
  );
  const row = rows[0];
  if (!row) return null;
  const instances = await sql<Record<string, unknown>>(
    `SELECT identifier, name, created_at FROM instances WHERE license_key_id = $1 ORDER BY id`,
    [keyId],
  );
  const usage = asNumberRequired(row.instance_count ?? 0);
  return {
    id: asNumberRequired(row.id),
    lsId: asNumber(row.ls_id),
    key: String(row.key),
    customerEmail: (row.customer_email as string | null) ?? null,
    customerName: (row.customer_name as string | null) ?? null,
    customerId: asNumber(row.customer_id),
    productId: asNumber(row.product_id),
    productName: (row.product_name as string | null) ?? null,
    activationLimit: asNumber(row.activation_limit),
    activationUsage: usage,
    expiresAt: toIso8601((row.expires_at as Date | string | null) ?? null),
    createdAt: toIso8601((row.created_at as Date | string | null) ?? null),
    status: computeStatus({
      disabled: asBool(row.disabled),
      expiredFlag: asBool(row.expired_flag),
      expiresAt: (row.expires_at as Date | string | null) ?? null,
      instanceCount: usage,
    }),
    disabled: asBool(row.disabled),
    expiredFlag: asBool(row.expired_flag),
    subscriptionInactive: asBool(row.subscription_inactive),
    instances: instances.map((instance) => ({
      identifier: String(instance.identifier),
      name: String(instance.name),
      createdAt: toIso8601((instance.created_at as Date | string | null) ?? null),
    })),
  };
}
