export type LicenseStatus = "inactive" | "active" | "expired" | "disabled";

export function isExpired(opts: {
  expiredFlag: boolean;
  expiresAt: Date | string | null;
  now?: Date;
}): boolean {
  if (opts.expiredFlag) return true;
  if (!opts.expiresAt) return false;
  const expires = opts.expiresAt instanceof Date ? opts.expiresAt : new Date(opts.expiresAt);
  if (Number.isNaN(expires.getTime())) return false;
  const now = opts.now ?? new Date();
  return expires.getTime() <= now.getTime();
}

export function computeStatus(opts: {
  disabled: boolean;
  expiredFlag: boolean;
  expiresAt: Date | string | null;
  instanceCount: number;
  now?: Date;
}): LicenseStatus {
  if (opts.disabled) return "disabled";
  if (isExpired(opts)) return "expired";
  if (opts.instanceCount >= 1) return "active";
  return "inactive";
}
