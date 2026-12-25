export function parseDisabled(value: unknown, status?: unknown): boolean {
  if (typeof status === "string" && status.trim().toLowerCase() === "disabled") {
    return true;
  }
  if (value === true || value === 1) return true;
  if (value === false || value === 0 || value === null || value === undefined) return false;
  const text = String(value).trim().toLowerCase();
  if (text === "" || text === "0" || text === "false" || text === "no") return false;
  if (text === "1" || text === "true" || text === "yes") return true;
  return false;
}

export function parseActivationLimit(value: unknown): number | null | "invalid" {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) return "invalid";
    return value === 0 ? null : value;
  }
  const text = String(value).trim();
  if (text === "" || text.toLowerCase() === "null") return null;
  if (!/^-?\d+$/.test(text)) return "invalid";
  const n = Number(text);
  if (n < 0) return "invalid";
  return n === 0 ? null : n;
}

export function parseOptionalInt(value: unknown): number | null | "invalid" {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || !Number.isInteger(value)) return "invalid";
    return value;
  }
  const text = String(value).trim();
  if (text === "" || text.toLowerCase() === "null") return null;
  if (!/^-?\d+$/.test(text)) return "invalid";
  return Number(text);
}

export function trimKey(value: string): string {
  return value.trim();
}
