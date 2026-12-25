import { publicSeller } from "@/lib/auth";
import { requireSellerApi } from "@/lib/app-api";
import { jsonResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireSellerApi(request);
  if ("response" in auth) return auth.response;
  return jsonResponse({ seller: publicSeller(auth.seller) });
}
