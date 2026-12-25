import { requireSellerApi } from "@/lib/app-api";
import { asNumberRequired, sql } from "@/lib/db";
import { jsonResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const rows = await sql<{ keys: unknown; instances: unknown; products: unknown }>(
    `SELECT
       (SELECT COUNT(*) FROM license_keys WHERE seller_id = $1) AS keys,
       (SELECT COUNT(*) FROM instances i JOIN license_keys k ON k.id = i.license_key_id WHERE k.seller_id = $1) AS instances,
       (SELECT COUNT(*) FROM products WHERE seller_id = $1) AS products`,
    [auth.seller.id],
  );
  return jsonResponse({
    keys: asNumberRequired(rows[0]?.keys ?? 0),
    instances: asNumberRequired(rows[0]?.instances ?? 0),
    products: asNumberRequired(rows[0]?.products ?? 0),
  });
}
