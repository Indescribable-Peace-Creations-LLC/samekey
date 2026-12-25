import { requireSellerApi } from "@/lib/app-api";
import { sql } from "@/lib/db";
import { jsonResponse } from "@/lib/http";
import { getKeyDetail } from "@/lib/keys";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const keyId = Number(id);
  const detail = Number.isInteger(keyId) ? await getKeyDetail(auth.seller.id, keyId) : null;
  if (!detail) return jsonResponse({ error: "Key not found." }, 404);
  await sql("DELETE FROM instances WHERE license_key_id = $1", [detail.id]);
  const updated = await getKeyDetail(auth.seller.id, detail.id);
  return jsonResponse({ key: updated });
}
