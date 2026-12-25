import { requireSellerApi, readJson } from "@/lib/app-api";
import { asNumber, asNumberRequired, sql } from "@/lib/db";
import { jsonResponse } from "@/lib/http";
import { parseOptionalInt } from "@/lib/normalize";

export const dynamic = "force-dynamic";

function serialize(row: Record<string, unknown>) {
  return {
    id: asNumberRequired(row.id),
    name: row.name,
    ls_store_id: asNumber(row.ls_store_id),
    ls_product_id: asNumber(row.ls_product_id),
    ls_variant_id: asNumber(row.ls_variant_id),
    product_name: row.product_name,
    variant_name: row.variant_name,
  };
}

export async function GET(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const rows = await sql<Record<string, unknown>>(
    `SELECT id, name, ls_store_id, ls_product_id, ls_variant_id, product_name, variant_name
     FROM products WHERE seller_id = $1 ORDER BY id`,
    [auth.seller.id],
  );
  return jsonResponse({ products: rows.map(serialize) });
}

export async function POST(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonResponse({ error: "Request body could not be parsed." }, 400);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return jsonResponse({ error: "Product name is required." }, 400);
  const fields = ["ls_store_id", "ls_product_id", "ls_variant_id"] as const;
  const ints: Record<string, number | null> = {};
  for (const field of fields) {
    const parsed = parseOptionalInt(body[field] ?? null);
    if (parsed === "invalid") return jsonResponse({ error: `${field} must be a number.` }, 400);
    ints[field] = parsed;
  }
  const productName = typeof body.product_name === "string" ? body.product_name.trim() || name : name;
  const variantName = typeof body.variant_name === "string" ? body.variant_name.trim() || null : null;
  const inserted = await sql<Record<string, unknown>>(
    `INSERT INTO products (seller_id, name, ls_store_id, ls_product_id, ls_variant_id, product_name, variant_name)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING id, name, ls_store_id, ls_product_id, ls_variant_id, product_name, variant_name`,
    [
      auth.seller.id,
      name,
      ints.ls_store_id,
      ints.ls_product_id,
      ints.ls_variant_id,
      productName,
      variantName,
    ],
  );
  return jsonResponse({ product: serialize(inserted[0]) }, 201);
}
