import { requireSellerApi, readJson } from "@/lib/app-api";
import { asNumber, asNumberRequired, sql } from "@/lib/db";
import { jsonResponse } from "@/lib/http";
import { parseOptionalInt } from "@/lib/normalize";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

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

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const productId = Number(id);
  if (!Number.isInteger(productId)) return jsonResponse({ error: "Product not found." }, 404);
  const existing = await sql<Record<string, unknown>>(
    "SELECT id FROM products WHERE id = $1 AND seller_id = $2",
    [productId, auth.seller.id],
  );
  if (!existing[0]) return jsonResponse({ error: "Product not found." }, 404);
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
  const updated = await sql<Record<string, unknown>>(
    `UPDATE products
     SET name = $1, ls_store_id = $2, ls_product_id = $3, ls_variant_id = $4, product_name = $5, variant_name = $6
     WHERE id = $7 AND seller_id = $8
     RETURNING id, name, ls_store_id, ls_product_id, ls_variant_id, product_name, variant_name`,
    [
      name,
      ints.ls_store_id,
      ints.ls_product_id,
      ints.ls_variant_id,
      productName,
      variantName,
      productId,
      auth.seller.id,
    ],
  );
  return jsonResponse({ product: serialize(updated[0]) });
}
