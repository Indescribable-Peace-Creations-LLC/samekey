import { randomUUID } from "node:crypto";
import { requireSellerApi, readJson } from "@/lib/app-api";
import { asNumberRequired, sql } from "@/lib/db";
import { jsonResponse } from "@/lib/http";
import { listKeys } from "@/lib/keys";
import { parseActivationLimit } from "@/lib/normalize";
import { parseFlexibleDate } from "@/lib/timestamps";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const url = new URL(request.url);
  const page = Number(url.searchParams.get("page") ?? "1") || 1;
  const productRaw = url.searchParams.get("product");
  const importRaw = url.searchParams.get("import");
  const result = await listKeys({
    sellerId: auth.seller.id,
    q: url.searchParams.get("q") ?? "",
    productId: productRaw ? Number(productRaw) : null,
    status: url.searchParams.get("status"),
    importId: importRaw ? Number(importRaw) : null,
    page,
  });
  return jsonResponse(result);
}

export async function POST(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const body = await readJson(request);
  if (!body) return jsonResponse({ error: "Request body could not be parsed." }, 400);
  const productId = Number(body.product_id);
  if (!Number.isInteger(productId)) {
    return jsonResponse({ error: "Choose a product." }, 400);
  }
  const product = await sql(
    "SELECT id FROM products WHERE id = $1 AND seller_id = $2",
    [productId, auth.seller.id],
  );
  if (!product[0]) return jsonResponse({ error: "Product not found." }, 404);
  const limit = parseActivationLimit(body.activation_limit ?? null);
  if (limit === "invalid") return jsonResponse({ error: "Activation limit must be a number or blank." }, 400);
  let expiresAt: string | null = null;
  if (body.expires_at !== undefined && body.expires_at !== null && String(body.expires_at).trim() !== "") {
    const parsed = parseFlexibleDate(body.expires_at);
    if (parsed === "invalid" || parsed === null) {
      return jsonResponse({ error: "Expiry date is not valid." }, 400);
    }
    expiresAt = parsed.toISOString();
  }
  const key = typeof body.key === "string" && body.key.trim() ? body.key.trim() : randomUUID();
  const customerName = typeof body.customer_name === "string" ? body.customer_name.trim() || null : null;
  const customerEmail = typeof body.customer_email === "string" ? body.customer_email.trim() || null : null;
  try {
    const inserted = await sql<{ id: unknown }>(
      `INSERT INTO license_keys (
         seller_id, product_id, key, key_lower, activation_limit, expires_at, customer_name, customer_email
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id`,
      [
        auth.seller.id,
        productId,
        key,
        key.toLowerCase(),
        limit,
        expiresAt,
        customerName,
        customerEmail,
      ],
    );
    return jsonResponse({ id: asNumberRequired(inserted[0].id), key }, 201);
  } catch {
    return jsonResponse({ error: "A key with this value already exists." }, 409);
  }
}
