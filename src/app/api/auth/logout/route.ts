import { clearSessionCookieHeader, logoutRequest } from "@/lib/auth";
import { jsonResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await logoutRequest(request);
  return jsonResponse({ ok: true }, 200, {
    "Set-Cookie": clearSessionCookieHeader(request),
  });
}
