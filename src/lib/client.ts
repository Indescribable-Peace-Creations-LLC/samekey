import { uiError } from "./ui-error";

export async function api<T>(
  path: string,
  init: RequestInit = {},
): Promise<{ ok: true; data: T; status: number } | { ok: false; error: string; status: number }> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(path, { ...init, headers, credentials: "same-origin" });
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!response.ok) {
    const error =
      parsed && typeof parsed === "object" && parsed !== null && "error" in parsed
        ? uiError(String((parsed as { error: unknown }).error))
        : `The request failed with status ${response.status}. Try again.`;
    return { ok: false, error, status: response.status };
  }
  return { ok: true, data: parsed as T, status: response.status };
}
