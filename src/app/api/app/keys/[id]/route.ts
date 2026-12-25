import { requireSellerApi, readJson } from "@/lib/app-api";
import { sql } from "@/lib/db";
import { jsonResponse } from "@/lib/http";
import { getKeyDetail } from "@/lib/keys";
import { parseActivationLimit } from "@/lib/normalize";
import { parseFlexibleDate } from "@/lib/timestamps";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function loadOwned(sellerId: number, idRaw: string) {
  const id = Number(idRaw);
  if (!Number.isInteger(id)) return null;
  return getKeyDetail(sellerId, id);
}

export async function GET(request: Request, ctx: Ctx) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const detail = await loadOwned(auth.seller.id, id);
  if (!detail) return jsonResponse({ error: "Key not found." }, 404);
  return jsonResponse({ key: detail });
}

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const detail = await loadOwned(auth.seller.id, id);
  if (!detail) return jsonResponse({ error: "Key not found." }, 404);
  const body = await readJson(request);
  if (!body) return jsonResponse({ error: "Request body could not be parsed." }, 400);

  let disabled = detail.disabled;
  let subscriptionInactive = detail.subscriptionInactive;
  let activationLimit = detail.activationLimit;
  let expiresAt = detail.expiresAt;
  let expiredFlag = detail.expiredFlag;

  if (typeof body.disabled === "boolean") disabled = body.disabled;
  if (typeof body.subscription_inactive === "boolean") {
    subscriptionInactive = body.subscription_inactive;
  }
  if ("activation_limit" in body) {
    const parsed = parseActivationLimit(body.activation_limit);
    if (parsed === "invalid") {
      return jsonResponse({ error: "Activation limit must be a number or blank." }, 400);
    }
    activationLimit = parsed;
  }
  if ("expires_at" in body) {
    if (body.expires_at === null || String(body.expires_at).trim() === "") {
      expiresAt = null;
      expiredFlag = false;
    } else {
      const parsed = parseFlexibleDate(body.expires_at);
      if (parsed === "invalid" || parsed === null) {
        return jsonResponse({ error: "Expiry date is not valid." }, 400);
      }
      expiresAt = parsed.toISOString();
      expiredFlag = false;
    }
  }

  await sql(
    `UPDATE license_keys
     SET disabled = $1, subscription_inactive = $2, activation_limit = $3, expires_at = $4, expired_flag = $5
     WHERE id = $6 AND seller_id = $7`,
    [disabled, subscriptionInactive, activationLimit, expiresAt, expiredFlag, detail.id, auth.seller.id],
  );
  const updated = await getKeyDetail(auth.seller.id, detail.id);
  return jsonResponse({ key: updated });
}

export async function DELETE(request: Request, ctx: Ctx) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const detail = await loadOwned(auth.seller.id, id);
  if (!detail) return jsonResponse({ error: "Key not found." }, 404);
  await sql("DELETE FROM license_keys WHERE id = $1 AND seller_id = $2", [detail.id, auth.seller.id]);
  return jsonResponse({ ok: true });
}
