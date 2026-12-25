export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

export function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Accept, Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

export function clientIp(request: Request): string {
  const trustProxy =
    process.env.TRUST_PROXY === "1" || (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
  if (trustProxy) {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first;
    }
    const realIp = request.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
  }
  return "local";
}

export async function readBodyText(request: Request, maxBytes: number): Promise<
  | { ok: true; text: string }
  | { ok: false; status: number; error: string }
> {
  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader) {
    const length = Number(lengthHeader);
    if (Number.isFinite(length) && length > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: `File is larger than ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      };
    }
  }
  const buffer = Buffer.from(await request.arrayBuffer());
  if (buffer.byteLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `File is larger than ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    };
  }
  return { ok: true, text: buffer.toString("utf8") };
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function slugFromEmail(email: string, suffix: string): string {
  const local = email.split("@")[0] ?? "seller";
  const base = local
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return `${base || "seller"}-${suffix}`;
}
