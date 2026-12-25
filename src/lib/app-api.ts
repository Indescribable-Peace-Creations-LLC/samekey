import { getSellerFromRequest, type Seller } from "./auth";
import { jsonResponse } from "./http";

export async function requireSellerApi(
  request: Request,
): Promise<{ seller: Seller } | { response: Response }> {
  const seller = await getSellerFromRequest(request);
  if (!seller) {
    return { response: jsonResponse({ error: "Sign in required." }, 401) };
  }
  return { seller };
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed = (await request.json()) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}
