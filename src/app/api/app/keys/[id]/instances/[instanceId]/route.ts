import { requireSellerApi } from "@/lib/app-api";
import { sql } from "@/lib/db";
import { jsonResponse } from "@/lib/http";
import { getKeyDetail } from "@/lib/keys";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; instanceId: string }> };

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const { id, instanceId } = await ctx.params;
  const keyId = Number(id);
  const detail = Number.isInteger(keyId) ? await getKeyDetail(auth.seller.id, keyId) : null;
  if (!detail) return jsonResponse({ error: "Key not found." }, 404);
  const deleted = await sql<{ identifier: string }>(
    "DELETE FROM instances WHERE license_key_id = $1 AND identifier = $2 RETURNING identifier",
    [detail.id, decodeURIComponent(instanceId)],
  );
  if (!deleted[0]) return jsonResponse({ error: "Instance not found." }, 404);
  const updated = await getKeyDetail(auth.seller.id, detail.id);
  return jsonResponse({ key: updated });
}
