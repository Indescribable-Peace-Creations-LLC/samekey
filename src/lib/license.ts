import { randomUUID } from "node:crypto";
import { asBool, asNumber, asNumberRequired, sql, withTransaction, type QueryFn } from "./db";
import { corsHeaders, jsonResponse } from "./http";
import { computeStatus, isExpired } from "./status";
import { toIso8601 } from "./timestamps";
import { trimKey } from "./normalize";

export type LicenseAction = "activate" | "validate" | "deactivate";

type KeyRow = {
  id: unknown;
  seller_id: unknown;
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
};

type ProductRow = {
  ls_store_id: unknown;
  ls_product_id: unknown;
  ls_variant_id: unknown;
  product_name: string | null;
  variant_name: string | null;
  name: string;
};

type InstanceRow = {
  identifier: string;
  name: string;
  created_at: Date | string;
};

const FLAG: Record<LicenseAction, "activated" | "valid" | "deactivated"> = {
  activate: "activated",
  validate: "valid",
  deactivate: "deactivated",
};

function licenseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { ...corsHeaders(), ...extra };
}

function flagBody(action: LicenseAction, error: string): Record<string, unknown> {
  return { [FLAG[action]]: false, error };
}

export async function parseLicenseParams(
  request: Request,
): Promise<{ ok: true; params: Record<string, string> } | { ok: false }> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  const raw = await request.text();
  if (raw.trim() === "") return { ok: true, params: {} };
  try {
    if (contentType.includes("application/json")) {
      const parsed = JSON.parse(raw) as unknown;
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return { ok: false };
      }
      const params: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (value === null || value === undefined) continue;
        params[key] = String(value);
      }
      return { ok: true, params };
    }
    const params: Record<string, string> = {};
    const search = new URLSearchParams(raw);
    for (const [key, value] of search.entries()) {
      params[key] = value;
    }
    if (Object.keys(params).length === 0 && raw.trim() !== "") {
      return { ok: false };
    }
    return { ok: true, params };
  } catch {
    return { ok: false };
  }
}

async function instanceCount(query: QueryFn, keyId: number): Promise<number> {
  const rows = await query<{ count: unknown }>(
    "SELECT COUNT(*)::int AS count FROM instances WHERE license_key_id = $1",
    [keyId],
  );
  return asNumberRequired(rows[0]?.count ?? 0);
}

async function loadProduct(query: QueryFn, productId: number | null): Promise<ProductRow | null> {
  if (productId === null) return null;
  const rows = await query<ProductRow>(
    `SELECT ls_store_id, ls_product_id, ls_variant_id, product_name, variant_name, name
     FROM products WHERE id = $1`,
    [productId],
  );
  return rows[0] ?? null;
}

function publicKeyId(row: KeyRow): number {
  return asNumber(row.ls_id) ?? asNumberRequired(row.id);
}

async function licenseKeyObject(query: QueryFn, row: KeyRow) {
  const count = await instanceCount(query, asNumberRequired(row.id));
  return {
    id: publicKeyId(row),
    status: computeStatus({
      disabled: asBool(row.disabled),
      expiredFlag: asBool(row.expired_flag),
      expiresAt: row.expires_at,
      instanceCount: count,
    }),
    key: row.key,
    activation_limit: asNumber(row.activation_limit),
    activation_usage: count,
    created_at: toIso8601(row.created_at),
    expires_at: toIso8601(row.expires_at),
  };
}

async function metaObject(query: QueryFn, row: KeyRow) {
  const product = await loadProduct(query, asNumber(row.product_id));
  return {
    store_id: asNumber(row.store_id) ?? asNumber(product?.ls_store_id) ?? null,
    order_id: asNumber(row.order_id),
    order_item_id: asNumber(row.order_item_id),
    product_id: asNumber(product?.ls_product_id) ?? null,
    product_name: product?.product_name || product?.name || null,
    variant_id: asNumber(product?.ls_variant_id) ?? null,
    variant_name: product?.variant_name ?? null,
    customer_id: asNumber(row.customer_id),
    customer_name: row.customer_name,
    customer_email: row.customer_email,
  };
}

function instanceObject(row: InstanceRow) {
  return {
    id: row.identifier,
    name: row.name,
    created_at: toIso8601(row.created_at),
  };
}

async function extras(query: QueryFn, row: KeyRow) {
  return {
    license_key: await licenseKeyObject(query, row),
    meta: await metaObject(query, row),
  };
}

async function findSeller(slug: string): Promise<{ id: number } | null> {
  const rows = await sql<{ id: unknown }>("SELECT id FROM sellers WHERE slug = $1", [slug]);
  if (!rows[0]) return null;
  return { id: asNumberRequired(rows[0].id) };
}

async function recordCall(sellerId: number): Promise<void> {
  await sql("INSERT INTO api_calls (seller_id) VALUES ($1)", [sellerId]);
}

function requiredFieldError(action: LicenseAction, field: string): Response {
  return jsonResponse(flagBody(action, `${field} is required.`), 422, licenseHeaders());
}

export async function handleLicenseRequest(
  request: Request,
  slug: string,
  action: LicenseAction,
): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: licenseHeaders() });
  }
  if (request.method === "GET") {
    return jsonResponse({ error: "Method not allowed." }, 405, {
      ...licenseHeaders(),
      Allow: "POST",
    });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, {
      ...licenseHeaders(),
      Allow: "POST",
    });
  }

  const seller = await findSeller(slug);
  if (!seller) {
    return jsonResponse({ error: "Seller not found." }, 404, licenseHeaders());
  }

  const parsed = await parseLicenseParams(request);
  if (!parsed.ok) {
    return jsonResponse(flagBody(action, "Request body could not be parsed."), 422, licenseHeaders());
  }
  const params = parsed.params;
  const licenseKey = trimKey(params.license_key ?? "");
  if (!licenseKey) return requiredFieldError(action, "license_key");

  if (action === "activate") {
    const instanceName = (params.instance_name ?? "").trim();
    if (!instanceName) return requiredFieldError(action, "instance_name");
    if (instanceName.length > 255) {
      return jsonResponse(
        flagBody(action, "instance_name must be 255 characters or fewer."),
        422,
        licenseHeaders(),
      );
    }
  }
  if (action === "deactivate") {
    const instanceId = (params.instance_id ?? "").trim();
    if (!instanceId) return requiredFieldError(action, "instance_id");
  }

  await recordCall(seller.id);

  return withTransaction(async (query) => {
    const keys = await query<KeyRow>(
      `SELECT id, seller_id, product_id, ls_id, key, activation_limit, disabled, expired_flag,
              subscription_inactive, expires_at, created_at, customer_id, customer_name,
              customer_email, order_id, order_item_id, store_id
       FROM license_keys
       WHERE seller_id = $1 AND key_lower = $2
       FOR UPDATE`,
      [seller.id, licenseKey.toLowerCase()],
    );
    const key = keys[0];
    if (!key) {
      return jsonResponse(flagBody(action, "license_key not found."), 404, licenseHeaders());
    }

    const keyId = asNumberRequired(key.id);
    const requestedInstance = (params.instance_id ?? "").trim();

    if ((action === "validate" && requestedInstance) || action === "deactivate") {
      const found = await query<InstanceRow>(
        `SELECT identifier, name, created_at FROM instances
         WHERE license_key_id = $1 AND identifier = $2`,
        [keyId, requestedInstance],
      );
      if (!found[0]) {
        return jsonResponse(flagBody(action, "instance_id not found."), 404, licenseHeaders());
      }
    }

    if (asBool(key.disabled)) {
      return jsonResponse(
        { ...flagBody(action, "This license key is disabled."), ...(await extras(query, key)) },
        400,
        licenseHeaders(),
      );
    }
    if (
      isExpired({
        expiredFlag: asBool(key.expired_flag),
        expiresAt: key.expires_at,
      })
    ) {
      return jsonResponse(
        { ...flagBody(action, "This license key is expired."), ...(await extras(query, key)) },
        400,
        licenseHeaders(),
      );
    }

    if (action === "activate") {
      if (asBool(key.subscription_inactive)) {
        return jsonResponse(
          {
            ...flagBody(action, "This license key's subscription is not active."),
            ...(await extras(query, key)),
          },
          400,
          licenseHeaders(),
        );
      }
      const limit = asNumber(key.activation_limit);
      const usage = await instanceCount(query, keyId);
      if (limit !== null && usage >= limit) {
        return jsonResponse(
          {
            ...flagBody(action, "This license key has reached the activation limit."),
            ...(await extras(query, key)),
          },
          400,
          licenseHeaders(),
        );
      }
      const identifier = randomUUID();
      const name = (params.instance_name ?? "").trim();
      const inserted = await query<InstanceRow>(
        `INSERT INTO instances (license_key_id, identifier, name)
         VALUES ($1, $2, $3)
         RETURNING identifier, name, created_at`,
        [keyId, identifier, name],
      );
      return jsonResponse(
        {
          activated: true,
          error: null,
          license_key: await licenseKeyObject(query, key),
          instance: instanceObject(inserted[0]),
          meta: await metaObject(query, key),
        },
        200,
        licenseHeaders(),
      );
    }

    if (action === "validate") {
      let instance: ReturnType<typeof instanceObject> | null = null;
      if (requestedInstance) {
        const found = await query<InstanceRow>(
          `SELECT identifier, name, created_at FROM instances
           WHERE license_key_id = $1 AND identifier = $2`,
          [keyId, requestedInstance],
        );
        instance = instanceObject(found[0]);
      }
      return jsonResponse(
        {
          valid: true,
          error: null,
          license_key: await licenseKeyObject(query, key),
          instance,
          meta: await metaObject(query, key),
        },
        200,
        licenseHeaders(),
      );
    }

    await query("DELETE FROM instances WHERE license_key_id = $1 AND identifier = $2", [
      keyId,
      requestedInstance,
    ]);
    return jsonResponse(
      {
        deactivated: true,
        error: null,
        license_key: await licenseKeyObject(query, key),
        meta: await metaObject(query, key),
      },
      200,
      licenseHeaders(),
    );
  });
}

export async function licenseMethodNotAllowed(): Promise<Response> {
  return jsonResponse({ error: "Method not allowed." }, 405, {
    ...licenseHeaders(),
    Allow: "POST",
  });
}
