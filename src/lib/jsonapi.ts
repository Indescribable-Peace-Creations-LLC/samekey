export type JsonApiItem = {
  type?: string;
  id?: string;
  attributes?: Record<string, unknown>;
};

export type ExtractResult =
  | { ok: true; items: JsonApiItem[]; kind: "license-keys" | "license-key-instances" | "unknown" }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function itemsFromPage(page: unknown): JsonApiItem[] | null {
  if (Array.isArray(page)) {
    if (page.every((item) => isRecord(item) && ("attributes" in item || "type" in item || "id" in item))) {
      return page as JsonApiItem[];
    }
    return null;
  }
  if (isRecord(page) && Array.isArray(page.data)) {
    return page.data as JsonApiItem[];
  }
  return null;
}

export function extractJsonApiItems(parsed: unknown): ExtractResult {
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return { ok: true, items: [], kind: "unknown" };
    }
    const first = parsed[0];
    if (isRecord(first) && Array.isArray(first.data)) {
      const items: JsonApiItem[] = [];
      for (let i = 0; i < parsed.length; i += 1) {
        const pageItems = itemsFromPage(parsed[i]);
        if (!pageItems) {
          return { ok: false, error: `Page ${i + 1} is not a JSON:API list response.` };
        }
        items.push(...pageItems);
      }
      return { ok: true, items, kind: detectKind(items) };
    }
    if (isRecord(first) && ("attributes" in first || "type" in first)) {
      return { ok: true, items: parsed as JsonApiItem[], kind: detectKind(parsed as JsonApiItem[]) };
    }
    return { ok: false, error: "JSON array is not a list of pages or license records." };
  }

  if (isRecord(parsed) && Array.isArray(parsed.data)) {
    const items = parsed.data as JsonApiItem[];
    return { ok: true, items, kind: detectKind(items) };
  }

  return { ok: false, error: "JSON is not a Lemon Squeezy list response or an array of pages." };
}

function detectKind(items: JsonApiItem[]): "license-keys" | "license-key-instances" | "unknown" {
  const types = new Set(items.map((item) => item.type).filter(Boolean));
  if (types.size === 1 && types.has("license-keys")) return "license-keys";
  if (types.size === 1 && types.has("license-key-instances")) return "license-key-instances";
  if (items.some((item) => item.attributes && "identifier" in item.attributes)) {
    return "license-key-instances";
  }
  if (items.some((item) => item.attributes && "key" in item.attributes)) {
    return "license-keys";
  }
  return "unknown";
}

export function looksLikeBinary(text: string): boolean {
  if (text.includes("\u0000")) return true;
  let weird = 0;
  const sample = text.slice(0, 800);
  for (let i = 0; i < sample.length; i += 1) {
    const code = sample.charCodeAt(i);
    if (code < 9 || (code > 13 && code < 32)) weird += 1;
  }
  return sample.length > 0 && weird / sample.length > 0.1;
}
