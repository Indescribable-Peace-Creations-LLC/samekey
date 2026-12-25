import { describe, expect, it } from "vitest";
import { extractJsonApiItems } from "@/lib/jsonapi";
import { parseImportContent } from "@/lib/importer";

const page = {
  data: [
    {
      type: "license-keys",
      id: "1",
      attributes: { key: "abc", activation_limit: 1 },
    },
  ],
};

describe("JSON:API parser", () => {
  it("reads a single page", () => {
    const result = extractJsonApiItems(page);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.items).toHaveLength(1);
    expect(result.kind).toBe("license-keys");
  });

  it("reads an array of pages", () => {
    const result = extractJsonApiItems([page, { data: [] }]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.items).toHaveLength(1);
  });

  it("treats empty data as no keys", () => {
    const preview = parseImportContent(JSON.stringify({ data: [] }));
    expect(preview.emptyMessage).toBe("No license keys found");
  });
});
