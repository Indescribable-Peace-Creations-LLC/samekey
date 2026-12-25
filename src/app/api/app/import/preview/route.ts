import { requireSellerApi } from "@/lib/app-api";
import { jsonResponse } from "@/lib/http";
import { enrichPreview } from "@/lib/import-commit";
import { parseImportContent } from "@/lib/importer";
import { readImportPayload } from "@/lib/import-payload";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const payload = await readImportPayload(request);
  if (!payload.ok) return payload.response;
  const parsed = parseImportContent(payload.content);
  const preview = await enrichPreview(auth.seller.id, parsed, {
    defaultProductId: payload.defaultProductId,
    createProductName: payload.createProductName,
  });
  return jsonResponse({ preview });
}
