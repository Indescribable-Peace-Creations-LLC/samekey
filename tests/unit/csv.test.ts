import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "@/lib/csv";

describe("CSV parser", () => {
  it("parses quoted fields, commas, CRLF, and a UTF-8 BOM", () => {
    const input = "\uFEFFid,key,user_name\r\n1,abc,\"Pat, Quoted\"\r\n";
    const result = parseCsv(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.headers).toEqual(["id", "key", "user_name"]);
    expect(result.rows[0].user_name).toBe("Pat, Quoted");
  });

  it("reports an unclosed quote", () => {
    const result = parseCsv('id,key\n1,"abc');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/Unclosed quote/);
  });

  it("prefixes formula-leading cells on export", () => {
    const csv = toCsv(["name"], [["=cmd"], ["ok"]]);
    expect(csv).toContain("'=cmd");
    expect(csv).toContain("ok");
  });
});
