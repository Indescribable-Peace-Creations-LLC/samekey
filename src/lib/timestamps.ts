export function toIso8601(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const iso = date.toISOString();
  return iso.replace("Z", "000Z").replace(/\.(\d{3})000Z$/, ".$1000Z");
}

export function parseFlexibleDate(raw: unknown): Date | null | "invalid" {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (text === "" || text.toLowerCase() === "null") return null;
  const spaced = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.\d+)?$/.exec(text);
  if (spaced) {
    const date = new Date(`${spaced[1]}T${spaced[2]}Z`);
    return Number.isNaN(date.getTime()) ? "invalid" : date;
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return "invalid";
  return date;
}
