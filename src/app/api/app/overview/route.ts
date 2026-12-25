import { requireSellerApi } from "@/lib/app-api";
import { asNumberRequired, sql } from "@/lib/db";
import { jsonResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const sellerId = auth.seller.id;
  const keys = await sql<{ count: unknown }>(
    "SELECT COUNT(*)::int AS count FROM license_keys WHERE seller_id = $1",
    [sellerId],
  );
  const instances = await sql<{ count: unknown }>(
    `SELECT COUNT(*)::int AS count FROM instances i
     JOIN license_keys k ON k.id = i.license_key_id
     WHERE k.seller_id = $1`,
    [sellerId],
  );
  const disabled = await sql<{ count: unknown }>(
    "SELECT COUNT(*)::int AS count FROM license_keys WHERE seller_id = $1 AND disabled = TRUE",
    [sellerId],
  );
  const expired = await sql<{ count: unknown }>(
    `SELECT COUNT(*)::int AS count FROM license_keys
     WHERE seller_id = $1 AND disabled = FALSE
       AND (expired_flag = TRUE OR (expires_at IS NOT NULL AND expires_at <= now()))`,
    [sellerId],
  );
  const calls = await sql<{ count: unknown }>(
    `SELECT COUNT(*)::int AS count FROM api_calls
     WHERE seller_id = $1 AND created_at >= now() - interval '7 days'`,
    [sellerId],
  );
  const products = await sql<{ count: unknown }>(
    "SELECT COUNT(*)::int AS count FROM products WHERE seller_id = $1",
    [sellerId],
  );
  return jsonResponse({
    keys: asNumberRequired(keys[0]?.count ?? 0),
    instances: asNumberRequired(instances[0]?.count ?? 0),
    disabled: asNumberRequired(disabled[0]?.count ?? 0),
    expired: asNumberRequired(expired[0]?.count ?? 0),
    apiCalls7d: asNumberRequired(calls[0]?.count ?? 0),
    products: asNumberRequired(products[0]?.count ?? 0),
    slug: auth.seller.slug,
  });
}
