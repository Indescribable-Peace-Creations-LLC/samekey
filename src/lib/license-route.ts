import { clientIp, corsHeaders, jsonResponse } from "./http";
import { handleLicenseRequest, type LicenseAction } from "./license";
import { hitRateLimit, LICENSE_RATE_LIMIT } from "./rate-limit";

export async function licenseRoute(
  request: Request,
  slug: string,
  action: LicenseAction,
): Promise<Response> {
  if (request.method === "OPTIONS") {
    return handleLicenseRequest(request, slug, action);
  }
  if (request.method !== "GET") {
    const limited = await hitRateLimit("license", clientIp(request), LICENSE_RATE_LIMIT);
    if (!limited.allowed) {
      return jsonResponse({ error: "Too many requests." }, 429, {
        ...corsHeaders(),
        "Retry-After": String(limited.retryAfter),
      });
    }
  }
  return handleLicenseRequest(request, slug, action);
}
