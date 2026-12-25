import { randomUUID } from "node:crypto";
import { asNumber, asNumberRequired, sql, withTransaction } from "./db";
import { capPreviewRows, parseImportContent } from "./importer";
import type { ImportPreview, NormalizedInstance, NormalizedKey } from "./import-types";

export type ProductChoice = {
  defaultProductId: number | null;
  createProductName?: string | null;
};

type ExistingKey = { id: unknown; ls_id: unknown; key_lower: string };
type ExistingInstance = { identifier: string };
type ProductRow = { id: unknown; ls_product_id: unknown; name: string };

async function existingKeys(sellerId: number): Promise<ExistingKey[]> {
  return sql<ExistingKey>(
    "SELECT id, ls_id, key_lower FROM license_keys WHERE seller_id = $1",
    [sellerId],
  );
}

async function existingInstances(sellerId: number): Promise<Set<string>> {
  const rows = await sql<ExistingInstance>(
    `SELECT i.identifier
     FROM instances i
     JOIN license_keys k ON k.id = i.license_key_id
     WHERE k.seller_id = $1`,
    [sellerId],
  );
  return new Set(rows.map((r) => r.identifier));
}

async function sellerProducts(sellerId: number): Promise<ProductRow[]> {
  return sql<ProductRow>(
    "SELECT id, ls_product_id, name FROM products WHERE seller_id = $1",
    [sellerId],
  );
}

export async function enrichPreview(
  sellerId: number,
  preview: ImportPreview,
  choice: ProductChoice,
): Promise<ImportPreview> {
  if (preview.parseError || preview.emptyMessage) return capPreviewRows(preview);

  const keys = await existingKeys(sellerId);
  const keyLowers = new Set(keys.map((k) => k.key_lower));
  const lsIds = new Map<number, number>();
  for (const key of keys) {
    const ls = asNumber(key.ls_id);
    if (ls !== null) lsIds.set(ls, asNumberRequired(key.id));
    lsIds.set(asNumberRequired(key.id), asNumberRequired(key.id));
  }
  const products = await sellerProducts(sellerId);
  const productByLs = new Map<number, number>();
  for (const product of products) {
    const ls = asNumber(product.ls_product_id);
    if (ls !== null) productByLs.set(ls, asNumberRequired(product.id));
  }
  const identifiers = await existingInstances(sellerId);

  const next: ImportPreview = {
    ...preview,
    counts: {
      keys: { willImport: 0, duplicates: 0, skipped: 0, errors: preview.counts.keys.errors },
      instances: { willImport: 0, duplicates: 0, skipped: 0, errors: preview.counts.instances.errors },
      products: { ...preview.counts.products },
    },
    rows: preview.rows.filter((row) => row.disposition === "error" || row.disposition === "duplicate"),
    keys: [],
    instances: [],
  };

  const fileLsIds = new Set<number>();
  preview.keys.forEach((key, idx) => {
    if (key.lsId !== null) fileLsIds.add(key.lsId);
    if (keyLowers.has(key.key.toLowerCase())) {
      next.counts.keys.duplicates += 1;
      next.rows.push({
        index: idx + 1,
        kind: "key",
        disposition: "duplicate",
        reason: "This key is already in your account and will not be overwritten.",
        label: key.key,
      });
      return;
    }
    const mapped =
      (key.productLocalId !== null &&
        products.some((p) => asNumberRequired(p.id) === key.productLocalId) &&
        key.productLocalId) ||
      (key.productLsId !== null ? productByLs.get(key.productLsId) ?? null : null) ||
      choice.defaultProductId;
    if (!mapped && preview.detectedFormat !== "samekey-export") {
      next.needsProductChoice = true;
    }
    next.keys.push(key);
    next.counts.keys.willImport += 1;
    next.rows.push({
      index: idx + 1,
      kind: "key",
      disposition: "import",
      reason: mapped ? "Ready to import." : "Ready to import after you choose a product.",
      label: key.key,
    });
  });

  preview.instances.forEach((instance, idx) => {
    if (identifiers.has(instance.identifier)) {
      next.counts.instances.duplicates += 1;
      next.rows.push({
        index: idx + 1,
        kind: "instance",
        disposition: "duplicate",
        reason: "This instance identifier is already in your account.",
        label: instance.identifier,
      });
      return;
    }
    const matchedLs =
      instance.licenseKeyLsId !== null &&
      (lsIds.has(instance.licenseKeyLsId) || fileLsIds.has(instance.licenseKeyLsId));
    const matchedLocal =
      instance.licenseKeyLocalId !== null &&
      (lsIds.has(instance.licenseKeyLocalId) ||
        preview.keys.some((k) => k.lsId === instance.licenseKeyLocalId));
    if (!matchedLs && !matchedLocal) {
      next.counts.instances.skipped += 1;
      next.rows.push({
        index: idx + 1,
        kind: "instance",
        disposition: "skipped",
        reason: `No license key with id ${instance.licenseKeyLsId ?? instance.licenseKeyLocalId} was found in this file or your account.`,
        label: instance.identifier,
      });
      return;
    }
    next.instances.push(instance);
    next.counts.instances.willImport += 1;
    next.rows.push({
      index: idx + 1,
      kind: "instance",
      disposition: "import",
      reason: "Ready to import.",
      label: instance.identifier,
    });
  });

  next.unmatchedProductIds = [
    ...new Set(
      next.keys
        .map((k) => k.productLsId)
        .filter((id): id is number => id !== null && !productByLs.has(id)),
    ),
  ];
  if (next.unmatchedProductIds.length > 0 && !choice.defaultProductId && !choice.createProductName) {
    next.needsProductChoice = preview.detectedFormat !== "samekey-export";
  }
  return capPreviewRows(next);
}

function resolveProductId(
  key: NormalizedKey,
  products: ProductRow[],
  productByLs: Map<number, number>,
  localMap: Map<number, number>,
  defaultProductId: number | null,
): number | null {
  if (key.productLocalId !== null && localMap.has(key.productLocalId)) {
    return localMap.get(key.productLocalId) ?? null;
  }
  if (key.productLocalId !== null && products.some((p) => asNumberRequired(p.id) === key.productLocalId)) {
    return key.productLocalId;
  }
  if (key.productLsId !== null && productByLs.has(key.productLsId)) {
    return productByLs.get(key.productLsId) ?? null;
  }
  return defaultProductId;
}

export async function commitImport(
  sellerId: number,
  content: string,
  choice: ProductChoice,
): Promise<{
  preview: ImportPreview;
  imported: { keys: number; instances: number; products: number };
  importId: number | null;
}> {
  const parsed = parseImportContent(content);
  const preview = await enrichPreview(sellerId, parsed, choice);
  if (preview.parseError) {
    return { preview, imported: { keys: 0, instances: 0, products: 0 }, importId: null };
  }
  if (
    preview.counts.keys.willImport === 0 &&
    preview.counts.instances.willImport === 0 &&
    preview.counts.products.willImport === 0
  ) {
    return { preview, imported: { keys: 0, instances: 0, products: 0 }, importId: null };
  }
  if (preview.needsProductChoice && !choice.defaultProductId && !choice.createProductName) {
    return { preview, imported: { keys: 0, instances: 0, products: 0 }, importId: null };
  }

  return withTransaction(async (query) => {
    let defaultProductId = choice.defaultProductId;
    if (choice.createProductName && choice.createProductName.trim()) {
      const created = await query<{ id: unknown }>(
        `INSERT INTO products (seller_id, name, product_name)
         VALUES ($1, $2, $2) RETURNING id`,
        [sellerId, choice.createProductName.trim()],
      );
      defaultProductId = asNumberRequired(created[0].id);
    }

    const localMap = new Map<number, number>();
    let productsImported = 0;
    if (parsed.detectedFormat === "samekey-export") {
      for (const product of parsed.products) {
        const existing = product.lsProductId
          ? await query<{ id: unknown }>(
              "SELECT id FROM products WHERE seller_id = $1 AND ls_product_id = $2",
              [sellerId, product.lsProductId],
            )
          : [];
        if (existing[0]) {
          if (product.localId !== null) localMap.set(product.localId, asNumberRequired(existing[0].id));
          continue;
        }
        const inserted = await query<{ id: unknown }>(
          `INSERT INTO products (seller_id, name, ls_store_id, ls_product_id, ls_variant_id, product_name, variant_name)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [
            sellerId,
            product.name,
            product.lsStoreId,
            product.lsProductId,
            product.lsVariantId,
            product.productName,
            product.variantName,
          ],
        );
        productsImported += 1;
        if (product.localId !== null) localMap.set(product.localId, asNumberRequired(inserted[0].id));
      }
    }

    const products = await query<ProductRow>(
      "SELECT id, ls_product_id, name FROM products WHERE seller_id = $1",
      [sellerId],
    );
    const productByLs = new Map<number, number>();
    for (const product of products) {
      const ls = asNumber(product.ls_product_id);
      if (ls !== null) productByLs.set(ls, asNumberRequired(product.id));
    }

    const summary = {
      keys: preview.counts.keys,
      instances: preview.counts.instances,
      products: preview.counts.products,
    };
    const importRows = await query<{ id: unknown }>(
      "INSERT INTO imports (seller_id, summary_json) VALUES ($1, $2) RETURNING id",
      [sellerId, JSON.stringify(summary)],
    );
    const importId = asNumberRequired(importRows[0].id);

    const lsToLocal = new Map<number, number>();
    const existing = await query<ExistingKey>(
      "SELECT id, ls_id, key_lower FROM license_keys WHERE seller_id = $1",
      [sellerId],
    );
    for (const row of existing) {
      const ls = asNumber(row.ls_id);
      if (ls !== null) lsToLocal.set(ls, asNumberRequired(row.id));
      lsToLocal.set(asNumberRequired(row.id), asNumberRequired(row.id));
    }

    let keysImported = 0;
    for (const key of preview.keys) {
      const productId = resolveProductId(key, products, productByLs, localMap, defaultProductId);
      const inserted = await query<{ id: unknown }>(
        `INSERT INTO license_keys (
           seller_id, product_id, ls_id, key, key_lower, activation_limit, disabled, expired_flag,
           subscription_inactive, expires_at, created_at, customer_id, customer_name, customer_email,
           order_id, order_item_id, store_id, import_id
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10, COALESCE($11::timestamptz, now()), $12,$13,$14,$15,$16,$17,$18
         )
         ON CONFLICT (seller_id, key_lower) DO NOTHING
         RETURNING id`,
        [
          sellerId,
          productId,
          key.lsId,
          key.key,
          key.key.toLowerCase(),
          key.activationLimit,
          key.disabled,
          key.expiredFlag,
          key.subscriptionInactive,
          key.expiresAt,
          key.createdAt,
          key.customerId,
          key.customerName,
          key.customerEmail,
          key.orderId,
          key.orderItemId,
          key.storeId,
          importId,
        ],
      );
      if (inserted[0]) {
        keysImported += 1;
        const localId = asNumberRequired(inserted[0].id);
        if (key.lsId !== null) lsToLocal.set(key.lsId, localId);
        lsToLocal.set(localId, localId);
      }
    }

    let instancesImported = 0;
    for (const instance of preview.instances) {
      const keyId = resolveInstanceKey(instance, lsToLocal);
      if (keyId === null) continue;
      const inserted = await query<{ id: unknown }>(
        `INSERT INTO instances (license_key_id, identifier, name, created_at)
         VALUES ($1, $2, $3, COALESCE($4::timestamptz, now()))
         ON CONFLICT (license_key_id, identifier) DO NOTHING
         RETURNING id`,
        [keyId, instance.identifier, instance.name, instance.createdAt],
      );
      if (inserted[0]) instancesImported += 1;
    }

    return {
      preview,
      imported: { keys: keysImported, instances: instancesImported, products: productsImported },
      importId,
    };
  });
}

function resolveInstanceKey(
  instance: NormalizedInstance,
  lsToLocal: Map<number, number>,
): number | null {
  if (instance.licenseKeyLocalId !== null && lsToLocal.has(instance.licenseKeyLocalId)) {
    return lsToLocal.get(instance.licenseKeyLocalId) ?? null;
  }
  if (instance.licenseKeyLsId !== null && lsToLocal.has(instance.licenseKeyLsId)) {
    return lsToLocal.get(instance.licenseKeyLsId) ?? null;
  }
  return null;
}

export function newPreviewId(): string {
  return randomUUID();
}
