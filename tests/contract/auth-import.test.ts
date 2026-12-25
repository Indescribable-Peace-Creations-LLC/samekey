import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { Session, baseUrl, createProduct, importContent, signup } from "./helpers";

const keysJson = await readFile("public/samples/sample-keys.json", "utf8");
const instancesJson = await readFile("public/samples/sample-instances.json", "utf8");
const keysCsv = await readFile("public/samples/sample-keys.csv", "utf8");
const instancesCsv = await readFile("public/samples/sample-instances.csv", "utf8");

describe("auth, tenant isolation, import and export", () => {
  it("signs up, rejects duplicates, and hides which login field failed", async () => {
    const session = new Session("203.0.113.50");
    const email = `auth-${Date.now()}@example.com`;
    const created = await signup(session, email);
    expect(created.status).toBe(201);
    const dup = await signup(new Session("203.0.113.51"), email);
    expect(dup.status).toBe(409);
    expect(((await dup.json()) as { error: string }).error).toMatch(/already exists/);

    const bad = await fetch(`${baseUrl()}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.52" },
      body: JSON.stringify({ email, password: "wrong-password" }),
    });
    expect(bad.status).toBe(401);
    expect(((await bad.json()) as { error: string }).error).toBe("Email or password is incorrect.");
  });

  it("redirects signed-out dashboard routes and returns 401 for app APIs", async () => {
    const page = await fetch(`${baseUrl()}/app/keys`, { redirect: "manual" });
    expect([302, 303, 307, 308]).toContain(page.status);
    expect(page.headers.get("location")).toMatch(/\/login/);
    const api = await fetch(`${baseUrl()}/api/app/overview`);
    expect(api.status).toBe(401);
  });

  it("imports all four sample formats, stays unchanged on preview, and reimports as duplicates", async () => {
    const session = new Session("203.0.113.60");
    await signup(session, `imp-${Date.now()}@example.com`);
    const productRes = await createProduct(session);
    const productId = ((await productRes.json()) as { product: { id: number } }).product.id;

    const before = await fetch(`${baseUrl()}/api/app/counts`, { headers: session.headers() });
    const beforeJson = await before.json();
    const previewOnly = await fetch(`${baseUrl()}/api/app/import/preview`, {
      method: "POST",
      headers: session.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ content: keysJson, default_product_id: productId }),
    });
    expect(previewOnly.status).toBe(200);
    const afterPreview = await fetch(`${baseUrl()}/api/app/counts`, { headers: session.headers() });
    expect(await afterPreview.json()).toEqual(beforeJson);

    const keys = await importContent(session, keysJson, productId);
    expect(keys.previewJson.preview.counts.keys.willImport).toBe(6);
    const instances = await importContent(session, instancesJson, productId);
    expect(instances.confirmJson.imported.instances).toBe(2);

    const again = await importContent(session, keysJson, productId);
    expect(again.previewJson.preview.counts.keys.duplicates).toBe(6);
    expect(again.confirmJson.imported.keys).toBe(0);

    const sessionCsv = new Session("203.0.113.61");
    await signup(sessionCsv, `csv-${Date.now()}@example.com`);
    const productCsv = await createProduct(sessionCsv);
    const csvProductId = ((await productCsv.json()) as { product: { id: number } }).product.id;
    const csvKeys = await importContent(sessionCsv, keysCsv, csvProductId);
    expect(csvKeys.confirmJson.imported.keys).toBe(6);
    const csvInstances = await importContent(sessionCsv, instancesCsv, csvProductId);
    expect(csvInstances.confirmJson.imported.instances).toBe(2);
  });

  it("exports JSON that round-trips into a fresh account", async () => {
    const session = new Session("203.0.113.70");
    await signup(session, `exp-${Date.now()}@example.com`);
    const productRes = await createProduct(session);
    const productId = ((await productRes.json()) as { product: { id: number } }).product.id;
    await importContent(session, keysJson, productId);
    await importContent(session, instancesJson, productId);
    const exported = await fetch(`${baseUrl()}/api/app/export?format=json`, {
      headers: session.headers(),
    });
    const json = await exported.text();
    expect(json).toContain("samekey-export-v1");

    const fresh = new Session("203.0.113.71");
    await signup(fresh, `fresh-${Date.now()}@example.com`);
    const imported = await importContent(fresh, json);
    expect(imported.confirmJson.imported.keys).toBe(6);
    expect(imported.confirmJson.imported.instances).toBe(2);
    const keys = await fetch(`${baseUrl()}/api/app/keys`, { headers: fresh.headers() });
    const list = (await keys.json()) as { keys: { id: number }[] };
    const detail = await fetch(`${baseUrl()}/api/app/keys/${list.keys.find(() => true)?.id}`, {
      headers: fresh.headers(),
    });
    expect(detail.status).toBe(200);
    const exportedAgain = await fetch(`${baseUrl()}/api/app/export?format=json`, {
      headers: fresh.headers(),
    });
    const round = (await exportedAgain.json()) as { instances: { identifier: string }[] };
    expect(round.instances.map((i) => i.identifier).sort()).toEqual(
      ["47596ad9-a811-4ebf-ac8a-03fc7b6d2a17", "f70a79fa-6054-433e-9c1b-6075344292e4"].sort(),
    );
  });

  it("isolates sellers and rejects oversized imports", async () => {
    const a = new Session("203.0.113.80");
    const b = new Session("203.0.113.81");
    await signup(a, `a-${Date.now()}@example.com`);
    await signup(b, `b-${Date.now()}@example.com`);
    const productA = await createProduct(a);
    const productId = ((await productA.json()) as { product: { id: number } }).product.id;
    await importContent(a, keysJson, productId);
    const list = await fetch(`${baseUrl()}/api/app/keys`, { headers: a.headers() });
    const keyId = ((await list.json()) as { keys: { id: number }[] }).keys[0].id;
    const stolen = await fetch(`${baseUrl()}/api/app/keys/${keyId}`, { headers: b.headers() });
    expect(stolen.status).toBe(404);

    const huge = "x".repeat(6 * 1024 * 1024);
    const oversized = await fetch(`${baseUrl()}/api/app/import/preview`, {
      method: "POST",
      headers: a.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ content: huge }),
    });
    expect(oversized.status).toBe(413);
    expect(((await oversized.json()) as { error: string }).error).toMatch(/5 MB/);
  });
});
