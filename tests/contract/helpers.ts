const BASE = process.env.SAMEKEY_BASE_URL?.trim() || "http://127.0.0.1:3456";

export function baseUrl(): string {
  return BASE;
}

export class Session {
  cookie = "";
  ip: string;

  constructor(ip: string) {
    this.ip = ip;
  }

  headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      "x-forwarded-for": this.ip,
      ...(this.cookie ? { cookie: this.cookie } : {}),
      ...extra,
    };
  }

  capture(response: Response) {
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) {
      this.cookie = setCookie.split(";")[0] ?? "";
    }
  }
}

export async function signup(session: Session, email: string, password = "password1") {
  const response = await fetch(`${BASE}/api/auth/signup`, {
    method: "POST",
    headers: session.headers({ "content-type": "application/json" }),
    body: JSON.stringify({ email, password }),
  });
  session.capture(response);
  return response;
}

export async function createProduct(session: Session, name = "Studio App") {
  const response = await fetch(`${BASE}/api/app/products`, {
    method: "POST",
    headers: session.headers({ "content-type": "application/json" }),
    body: JSON.stringify({
      name,
      ls_store_id: 1,
      ls_product_id: 1,
      ls_variant_id: 5,
      product_name: "Example Product",
      variant_name: "Default",
    }),
  });
  return response;
}

export async function importContent(
  session: Session,
  content: string,
  productId?: number,
) {
  const preview = await fetch(`${BASE}/api/app/import/preview`, {
    method: "POST",
    headers: session.headers({ "content-type": "application/json" }),
    body: JSON.stringify({ content, default_product_id: productId ?? null }),
  });
  const previewJson = await preview.json();
  const confirm = await fetch(`${BASE}/api/app/import/confirm`, {
    method: "POST",
    headers: session.headers({ "content-type": "application/json" }),
    body: JSON.stringify({ content, default_product_id: productId ?? null }),
  });
  return { preview, previewJson, confirm, confirmJson: await confirm.json() };
}

export async function licensePost(
  slug: string,
  action: "activate" | "validate" | "deactivate",
  body: string | Record<string, string>,
  ip: string,
  json = false,
) {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "x-forwarded-for": ip,
  };
  let payload: string;
  if (json) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  } else {
    headers["content-type"] = "application/x-www-form-urlencoded";
    payload = typeof body === "string" ? body : new URLSearchParams(body).toString();
  }
  return fetch(`${BASE}/s/${slug}/v1/licenses/${action}`, {
    method: "POST",
    headers,
    body: payload,
  });
}
