import { parseCsv } from "./csv";
import { extractJsonApiItems, looksLikeBinary, type JsonApiItem } from "./jsonapi";
import {
  parseActivationLimit,
  parseDisabled,
  parseOptionalInt,
} from "./normalize";
import { parseFlexibleDate } from "./timestamps";
import type {
  DetectedFormat,
  ImportPreview,
  NormalizedInstance,
  NormalizedKey,
  PreviewRow,
} from "./import-types";

const KEY_CSV_REQUIRED = ["key"];
const INSTANCE_CSV_REQUIRED = ["license_key_id", "identifier"];

function emptyCounts() {
  return { willImport: 0, duplicates: 0, skipped: 0, errors: 0 };
}

function emptyPreview(partial: Partial<ImportPreview> = {}): ImportPreview {
  return {
    detectedFormat: "unknown",
    emptyMessage: null,
    parseError: null,
    counts: { keys: emptyCounts(), instances: emptyCounts(), products: emptyCounts() },
    rows: [],
    hiddenRowCount: 0,
    needsProductChoice: false,
    unmatchedProductIds: [],
    keys: [],
    instances: [],
    products: [],
    ...partial,
  };
}

function attr(item: JsonApiItem): Record<string, unknown> {
  return item.attributes ?? {};
}

function asText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text === "" ? null : text;
}

function dateOrError(value: unknown, field: string): { ok: true; iso: string | null } | { ok: false; error: string } {
  const parsed = parseFlexibleDate(value);
  if (parsed === "invalid") return { ok: false, error: `${field} is not a valid date.` };
  return { ok: true, iso: parsed ? parsed.toISOString() : null };
}

function normalizeKeyRecord(
  source: Record<string, unknown>,
  index: number,
): { key?: NormalizedKey; row: PreviewRow } {
  const keyValue = source.key;
  if (keyValue === null || keyValue === undefined || String(keyValue).trim() === "") {
    return {
      row: {
        index,
        kind: "key",
        disposition: "error",
        reason: "Missing key.",
        label: `Row ${index}`,
      },
    };
  }
  const key = String(keyValue);
  const limit = parseActivationLimit(source.activation_limit);
  if (limit === "invalid") {
    return {
      row: {
        index,
        kind: "key",
        disposition: "error",
        reason: "activation_limit is not a valid number.",
        label: key,
      },
    };
  }
  const expires = dateOrError(source.expires_at, "expires_at");
  if (!expires.ok) {
    return {
      row: { index, kind: "key", disposition: "error", reason: expires.error, label: key },
    };
  }
  const created = dateOrError(source.created_at, "created_at");
  if (!created.ok) {
    return {
      row: { index, kind: "key", disposition: "error", reason: created.error, label: key },
    };
  }
  const lsId = parseOptionalInt(source.id);
  if (lsId === "invalid") {
    return {
      row: { index, kind: "key", disposition: "error", reason: "id is not a valid number.", label: key },
    };
  }
  const ints: Array<[string, unknown]> = [
    ["store_id", source.store_id],
    ["customer_id", source.customer_id],
    ["order_id", source.order_id],
    ["order_item_id", source.order_item_id],
    ["product_id", source.product_id],
  ];
  const parsedInts: Record<string, number | null> = {};
  for (const [name, value] of ints) {
    const parsed = parseOptionalInt(value);
    if (parsed === "invalid") {
      return {
        row: {
          index,
          kind: "key",
          disposition: "error",
          reason: `${name} is not a valid number.`,
          label: key,
        },
      };
    }
    parsedInts[name] = parsed;
  }
  const status = asText(source.status)?.toLowerCase() ?? "";
  const normalized: NormalizedKey = {
    lsId,
    key,
    activationLimit: limit,
    disabled: parseDisabled(source.disabled, source.status),
    expiredFlag: status === "expired",
    expiresAt: expires.iso,
    createdAt: created.iso,
    customerName: asText(source.user_name) ?? asText(source.customer_name),
    customerEmail: asText(source.user_email) ?? asText(source.customer_email),
    storeId: parsedInts.store_id,
    customerId: parsedInts.customer_id,
    orderId: parsedInts.order_id,
    orderItemId: parsedInts.order_item_id,
    productLsId: parsedInts.product_id,
    productLocalId: parseOptionalInt(source.product_local_id) === "invalid"
      ? null
      : (parseOptionalInt(source.product_local_id) as number | null),
    subscriptionInactive:
      source.subscription_inactive === true ||
      String(source.subscription_inactive ?? "").toLowerCase() === "true",
  };
  return {
    key: normalized,
    row: {
      index,
      kind: "key",
      disposition: "import",
      reason: "Ready to import.",
      label: key,
    },
  };
}

function normalizeInstanceRecord(
  source: Record<string, unknown>,
  index: number,
): { instance?: NormalizedInstance; row: PreviewRow } {
  const licenseKeyId = parseOptionalInt(source.license_key_id);
  const identifier = asText(source.identifier);
  if (licenseKeyId === "invalid" || licenseKeyId === null) {
    return {
      row: {
        index,
        kind: "instance",
        disposition: "error",
        reason: "license_key_id is missing or invalid.",
        label: identifier ?? `Row ${index}`,
      },
    };
  }
  if (!identifier) {
    return {
      row: {
        index,
        kind: "instance",
        disposition: "error",
        reason: "Missing identifier.",
        label: `Row ${index}`,
      },
    };
  }
  const created = dateOrError(source.created_at, "created_at");
  if (!created.ok) {
    return {
      row: {
        index,
        kind: "instance",
        disposition: "error",
        reason: created.error,
        label: identifier,
      },
    };
  }
  return {
    instance: {
      licenseKeyLsId: licenseKeyId,
      licenseKeyLocalId: null,
      identifier,
      name: asText(source.name) ?? "Imported instance",
      createdAt: created.iso,
    },
    row: {
      index,
      kind: "instance",
      disposition: "import",
      reason: "Ready to import.",
      label: identifier,
    },
  };
}

function detectCsvFormat(headers: string[]): DetectedFormat {
  const set = new Set(headers.map((h) => h.trim()));
  if (set.has("identifier") && set.has("license_key_id")) return "instances-csv";
  if (set.has("key")) return "keys-csv";
  return "unknown";
}

function jsonItemsToKeySources(items: JsonApiItem[]): Record<string, unknown>[] {
  return items.map((item) => ({
    id: item.id,
    ...(item.attributes ?? {}),
  }));
}

export function parseImportContent(content: string, forcedFormat?: DetectedFormat): ImportPreview {
  if (looksLikeBinary(content)) {
    return emptyPreview({ parseError: "This file looks like binary data, not JSON or CSV." });
  }
  const trimmed = content.trim();
  if (trimmed === "") {
    return emptyPreview({
      emptyMessage: "No license keys found",
      detectedFormat: forcedFormat ?? "unknown",
    });
  }

  const looksJson = trimmed.startsWith("{") || trimmed.startsWith("[");
  if (looksJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return emptyPreview({ parseError: "JSON could not be parsed. The file may be truncated or invalid." });
    }
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      ((parsed as { format?: string }).format === "samekey-export-v1" ||
        (parsed as { format?: string }).format === "keycarry-export-v1")
    ) {
      return previewExport(parsed as Record<string, unknown>);
    }
    const extracted = extractJsonApiItems(parsed);
    if (!extracted.ok) {
      return emptyPreview({ parseError: extracted.error });
    }
    const kind =
      forcedFormat === "instances-json" || extracted.kind === "license-key-instances"
        ? "instances-json"
        : "keys-json";
    if (kind === "instances-json") {
      return previewInstances(
        extracted.items.map((item) => ({
          license_key_id: attr(item).license_key_id,
          identifier: attr(item).identifier,
          name: attr(item).name,
          created_at: attr(item).created_at,
        })),
        "instances-json",
      );
    }
    return previewKeys(jsonItemsToKeySources(extracted.items), "keys-json");
  }

  const csv = parseCsv(content);
  if (!csv.ok) {
    return emptyPreview({ parseError: csv.error });
  }
  const format = forcedFormat && forcedFormat.endsWith("csv") ? forcedFormat : detectCsvFormat(csv.headers);
  if (format === "instances-csv") {
    for (const required of INSTANCE_CSV_REQUIRED) {
      if (!csv.headers.includes(required)) {
        return emptyPreview({
          parseError: `CSV is missing required column "${required}".`,
          detectedFormat: format,
        });
      }
    }
    return previewInstances(csv.rows, "instances-csv");
  }
  if (format === "keys-csv") {
    for (const required of KEY_CSV_REQUIRED) {
      if (!csv.headers.includes(required)) {
        return emptyPreview({
          parseError: `CSV is missing required column "${required}".`,
          detectedFormat: "keys-csv",
        });
      }
    }
    return previewKeys(csv.rows, "keys-csv");
  }
  return emptyPreview({
    parseError: "Could not detect a keys or instances file. Check the header row or JSON shape.",
  });
}

function previewKeys(sources: Record<string, unknown>[], format: DetectedFormat): ImportPreview {
  if (sources.length === 0) {
    return emptyPreview({ detectedFormat: format, emptyMessage: "No license keys found" });
  }
  const preview = emptyPreview({ detectedFormat: format });
  const seen = new Set<string>();
  sources.forEach((source, idx) => {
    const index = idx + 1;
    const result = normalizeKeyRecord(source, index);
    if (!result.key) {
      preview.rows.push(result.row);
      preview.counts.keys.errors += 1;
      return;
    }
    const lower = result.key.key.toLowerCase();
    if (seen.has(lower)) {
      preview.rows.push({
        index,
        kind: "key",
        disposition: "duplicate",
        reason: "Duplicate key in this file; the first occurrence is kept.",
        label: result.key.key,
      });
      preview.counts.keys.duplicates += 1;
      return;
    }
    seen.add(lower);
    preview.keys.push(result.key);
    preview.rows.push(result.row);
    preview.counts.keys.willImport += 1;
  });
  preview.unmatchedProductIds = [
    ...new Set(preview.keys.map((k) => k.productLsId).filter((id): id is number => id !== null)),
  ];
  return preview;
}

function previewInstances(sources: Record<string, unknown>[], format: DetectedFormat): ImportPreview {
  if (sources.length === 0) {
    return emptyPreview({
      detectedFormat: format,
      emptyMessage: "No license key instances found",
    });
  }
  const preview = emptyPreview({ detectedFormat: format });
  const seen = new Set<string>();
  sources.forEach((source, idx) => {
    const index = idx + 1;
    const result = normalizeInstanceRecord(source, index);
    if (!result.instance) {
      preview.rows.push(result.row);
      preview.counts.instances.errors += 1;
      return;
    }
    const dedupe = `${result.instance.licenseKeyLsId}:${result.instance.identifier}`;
    if (seen.has(dedupe) || seen.has(result.instance.identifier)) {
      preview.rows.push({
        index,
        kind: "instance",
        disposition: "duplicate",
        reason: "Duplicate instance identifier in this file; the first occurrence is kept.",
        label: result.instance.identifier,
      });
      preview.counts.instances.duplicates += 1;
      return;
    }
    seen.add(dedupe);
    seen.add(result.instance.identifier);
    preview.instances.push(result.instance);
    preview.rows.push(result.row);
    preview.counts.instances.willImport += 1;
  });
  return preview;
}

function previewExport(parsed: Record<string, unknown>): ImportPreview {
  const preview = emptyPreview({ detectedFormat: "samekey-export" });
  const products = Array.isArray(parsed.products) ? parsed.products : [];
  const keys = Array.isArray(parsed.license_keys) ? parsed.license_keys : [];
  const instances = Array.isArray(parsed.instances) ? parsed.instances : [];

  products.forEach((raw, idx) => {
    const item = (raw ?? {}) as Record<string, unknown>;
    const name = asText(item.name);
    if (!name) {
      preview.rows.push({
        index: idx + 1,
        kind: "product",
        disposition: "error",
        reason: "Product name is missing.",
        label: `Product ${idx + 1}`,
      });
      preview.counts.products.errors += 1;
      return;
    }
    const localId = parseOptionalInt(item.id);
    preview.products.push({
      localId: localId === "invalid" ? null : localId,
      name,
      lsStoreId: parseOptionalInt(item.ls_store_id) === "invalid" ? null : (parseOptionalInt(item.ls_store_id) as number | null),
      lsProductId: parseOptionalInt(item.ls_product_id) === "invalid" ? null : (parseOptionalInt(item.ls_product_id) as number | null),
      lsVariantId: parseOptionalInt(item.ls_variant_id) === "invalid" ? null : (parseOptionalInt(item.ls_variant_id) as number | null),
      productName: asText(item.product_name),
      variantName: asText(item.variant_name),
    });
    preview.rows.push({
      index: idx + 1,
      kind: "product",
      disposition: "import",
      reason: "Ready to import.",
      label: name,
    });
    preview.counts.products.willImport += 1;
  });

  const keyPreview = previewKeys(
    keys.map((raw) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      return {
        id: item.ls_id ?? item.id,
        key: item.key,
        activation_limit: item.activation_limit,
        disabled: item.disabled,
        status: item.status,
        expires_at: item.expires_at,
        created_at: item.created_at,
        user_name: item.customer_name ?? item.user_name,
        user_email: item.customer_email ?? item.user_email,
        store_id: item.store_id,
        customer_id: item.customer_id,
        order_id: item.order_id,
        order_item_id: item.order_item_id,
        product_id: item.product_id,
        product_local_id: item.product_local_id,
        subscription_inactive: item.subscription_inactive,
      };
    }),
    "samekey-export",
  );
  preview.keys = keyPreview.keys;
  preview.counts.keys = keyPreview.counts.keys;
  preview.rows.push(...keyPreview.rows.map((row) => ({ ...row, index: row.index })));

  const instancePreview = previewInstances(
    instances.map((raw) => {
      const item = (raw ?? {}) as Record<string, unknown>;
      return {
        license_key_id: item.license_key_id ?? item.license_key_ls_id ?? item.license_key_local_id,
        identifier: item.identifier,
        name: item.name,
        created_at: item.created_at,
        license_key_local_id: item.license_key_local_id,
      };
    }),
    "samekey-export",
  );
  preview.instances = instancePreview.instances.map((instance, idx) => {
    const raw = (instances[idx] ?? {}) as Record<string, unknown>;
    const local = parseOptionalInt(raw.license_key_local_id);
    return {
      ...instance,
      licenseKeyLocalId: local === "invalid" ? null : local,
    };
  });
  preview.counts.instances = instancePreview.counts.instances;
  preview.rows.push(...instancePreview.rows);

  if (preview.keys.length === 0 && preview.instances.length === 0 && preview.products.length === 0) {
    preview.emptyMessage = "No license keys found";
  }
  return preview;
}

export function capPreviewRows(preview: ImportPreview, limit = 100): ImportPreview {
  if (preview.rows.length <= limit) return preview;
  return {
    ...preview,
    hiddenRowCount: preview.rows.length - limit,
    rows: preview.rows.slice(0, limit),
  };
}
