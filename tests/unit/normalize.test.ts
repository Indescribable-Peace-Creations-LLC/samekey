import { describe, expect, it } from "vitest";
import { parseActivationLimit, parseDisabled } from "@/lib/normalize";
import { parseFlexibleDate } from "@/lib/timestamps";

describe("normalization", () => {
  it("treats null, 0, and empty as unlimited", () => {
    expect(parseActivationLimit(null)).toBe(null);
    expect(parseActivationLimit(0)).toBe(null);
    expect(parseActivationLimit("")).toBe(null);
  });

  it("rejects non-numeric limits", () => {
    expect(parseActivationLimit("nope")).toBe("invalid");
  });

  it("parses disabled flags consistently", () => {
    expect(parseDisabled(0)).toBe(false);
    expect(parseDisabled(1)).toBe(true);
    expect(parseDisabled(true)).toBe(true);
    expect(parseDisabled("false")).toBe(false);
    expect(parseDisabled("true")).toBe(true);
    expect(parseDisabled(0, "disabled")).toBe(true);
  });

  it("parses ISO and spaced UTC dates", () => {
    const iso = parseFlexibleDate("2021-01-24T14:15:07.000000Z");
    const spaced = parseFlexibleDate("2021-03-25 11:10:18");
    expect(iso).toBeInstanceOf(Date);
    expect(spaced).toBeInstanceOf(Date);
    expect(parseFlexibleDate("not-a-date")).toBe("invalid");
  });
});
