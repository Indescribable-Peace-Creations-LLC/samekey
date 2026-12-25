import { requireSellerApi } from "@/lib/app-api";
import { sql } from "@/lib/db";
import { jsonResponse } from "@/lib/http";
import { commitImport } from "@/lib/import-commit";
import { readImportPayload } from "@/lib/import-payload";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const payload = await readImportPayload(request);
  if (!payload.ok) return payload.response;
  if (payload.defaultProductId) {
    const owned = await sql(
      "SELECT id FROM products WHERE id = $1 AND seller_id = $2",
      [payload.defaultProductId, auth.seller.id],
    );
    if (!owned[0]) return jsonResponse({ error: "Product not found." }, 404);
  }
  const result = await commitImport(auth.seller.id, payload.content, {
    defaultProductId: payload.defaultProductId,
    createProductName: payload.createProductName,
  });
  if (result.preview.parseError) {
    return jsonResponse({ error: result.preview.parseError, preview: result.preview }, 400);
  }
  if (result.preview.needsProductChoice && !payload.defaultProductId && !payload.createProductName) {
    return jsonResponse(
      { error: "Choose a product for keys that do not match a product ID.", preview: result.preview },
      400,
    );
  }
  return jsonResponse({
    imported: result.imported,
    importId: result.importId,
    preview: result.preview,
  });
}
