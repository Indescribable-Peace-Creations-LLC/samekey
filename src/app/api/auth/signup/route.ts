import { publicSeller, sessionCookieHeader, signupSeller } from "@/lib/auth";
import { clientIp, jsonResponse } from "@/lib/http";
import { hitRateLimit, LOGIN_RATE_LIMIT } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = await hitRateLimit("signup", clientIp(request), LOGIN_RATE_LIMIT);
  if (!limited.allowed) {
    return jsonResponse({ error: "Too many requests." }, 429, {
      "Retry-After": String(limited.retryAfter),
    });
  }
  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return jsonResponse({ error: "Request body could not be parsed." }, 400);
  }
  const email = typeof body.email === "string" ? body.email : "";
  const password = typeof body.password === "string" ? body.password : "";
  const result = await signupSeller(email, password);
  if (!result.ok) return jsonResponse({ error: result.error }, result.status);
  return jsonResponse(
    { seller: publicSeller(result.seller) },
    201,
    { "Set-Cookie": sessionCookieHeader(result.token, request, 60 * 60 * 24 * 30) },
  );
}
