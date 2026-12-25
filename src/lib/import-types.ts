export type RowDisposition = "import" | "duplicate" | "skipped" | "error";

export type PreviewRow = {
  index: number;
  kind: "key" | "instance" | "product";
  disposition: RowDisposition;
  reason: string;
  label: string;
};

export type NormalizedKey = {
  lsId: number | null;
  key: string;
  activationLimit: number | null;
  disabled: boolean;
  expiredFlag: boolean;
  expiresAt: string | null;
  createdAt: string | null;
  customerName: string | null;
  customerEmail: string | null;
  storeId: number | null;
  customerId: number | null;
  orderId: number | null;
  orderItemId: number | null;
  productLsId: number | null;
  productLocalId: number | null;
  subscriptionInactive: boolean;
};

export type NormalizedInstance = {
  licenseKeyLsId: number | null;
  licenseKeyLocalId: number | null;
  identifier: string;
  name: string;
  createdAt: string | null;
};

export type NormalizedProduct = {
  localId: number | null;
  name: string;
  lsStoreId: number | null;
  lsProductId: number | null;
  lsVariantId: number | null;
  productName: string | null;
  variantName: string | null;
};

export type DetectedFormat =
  | "keys-json"
  | "instances-json"
  | "keys-csv"
  | "instances-csv"
  | "samekey-export"
  | "unknown";

export type ImportPreview = {
  detectedFormat: DetectedFormat;
  emptyMessage: string | null;
  parseError: string | null;
  counts: {
    keys: { willImport: number; duplicates: number; skipped: number; errors: number };
    instances: { willImport: number; duplicates: number; skipped: number; errors: number };
    products: { willImport: number; duplicates: number; skipped: number; errors: number };
  };
  rows: PreviewRow[];
  hiddenRowCount: number;
  needsProductChoice: boolean;
  unmatchedProductIds: number[];
  keys: NormalizedKey[];
  instances: NormalizedInstance[];
  products: NormalizedProduct[];
};
