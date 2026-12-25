import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  Session,
  baseUrl,
  createProduct,
  importContent,
  licensePost,
  signup,
} from "./helpers";

const keysJson = await readFile("public/samples/sample-keys.json", "utf8");
const instancesJson = await readFile("public/samples/sample-instances.json", "utf8");

async function setupSeller(tag: string) {
  const session = new Session(`10.0.0.${Math.floor(Math.random() * 200) + 1}-${tag}`);
  const email = `${tag}-${Date.now()}@example.com`;
  const signupRes = await signup(session, email);
  expect(signupRes.status).toBe(201);
  const me = await fetch(`${baseUrl()}/api/app/me`, { headers: session.headers() });
  const meJson = (await me.json()) as { seller: { slug: string } };
  const productRes = await createProduct(session);
  const productJson = (await productRes.json()) as { product: { id: number } };
  await importContent(session, keysJson, productJson.product.id);
  await importContent(session, instancesJson, productJson.product.id);
  return { session, slug: meJson.seller.slug, productId: productJson.product.id };
}

describe("license API contract", () => {
  it("activates, validates, and deactivates with form and JSON bodies", async () => {
    const { slug } = await setupSeller("ok");
    const ip = "203.0.113.10";
    const activate = await licensePost(
      slug,
      "activate",
      { license_key: "80e15db5-c796-436b-850c-8f9c98a48abe", instance_name: "Test" },
      ip,
    );
    expect(activate.status).toBe(200);
    const activated = await activate.json();
    expect(Object.keys(activated).sort()).toEqual(
      ["activated", "error", "instance", "license_key", "meta"].sort(),
    );
    expect(activated.activated).toBe(true);
    expect(activated.error).toBe(null);
    expect(Object.keys(activated.license_key).sort()).toEqual(
      ["activation_limit", "activation_usage", "created_at", "expires_at", "id", "key", "status"].sort(),
    );
    expect(Object.keys(activated.instance).sort()).toEqual(["created_at", "id", "name"].sort());
    expect(Object.keys(activated.meta).sort()).toEqual(
      [
        "customer_email",
        "customer_id",
        "customer_name",
        "order_id",
        "order_item_id",
        "product_id",
        "product_name",
        "store_id",
        "variant_id",
        "variant_name",
      ].sort(),
    );
    expect(activated.license_key.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);

    const validate = await licensePost(
      slug,
      "validate",
      { license_key: "80e15db5-c796-436b-850c-8f9c98a48abe" },
      ip,
      true,
    );
    const validated = await validate.json();
    expect(validate.status).toBe(200);
    expect(validated.valid).toBe(true);
    expect(validated.instance).toBe(null);

    const validateInstance = await licensePost(
      slug,
      "validate",
      {
        license_key: "38b1460a-5104-4067-a91d-77b872934d51",
        instance_id: "47596ad9-a811-4ebf-ac8a-03fc7b6d2a17",
      },
      ip,
    );
    const withInstance = await validateInstance.json();
    expect(validateInstance.status).toBe(200);
    expect(withInstance.instance.id).toBe("47596ad9-a811-4ebf-ac8a-03fc7b6d2a17");

    const deactivate = await licensePost(
      slug,
      "deactivate",
      {
        license_key: "80e15db5-c796-436b-850c-8f9c98a48abe",
        instance_id: activated.instance.id,
      },
      ip,
      true,
    );
    const deactivated = await deactivate.json();
    expect(deactivate.status).toBe(200);
    expect(deactivated.deactivated).toBe(true);
    expect(deactivated.instance).toBeUndefined();
    expect(deactivated.license_key.activation_usage).toBe(0);
    expect(deactivated.license_key.status).toBe("inactive");

    const again = await licensePost(
      slug,
      "deactivate",
      {
        license_key: "80e15db5-c796-436b-850c-8f9c98a48abe",
        instance_id: activated.instance.id,
      },
      ip,
    );
    expect(again.status).toBe(404);
    expect(await again.json()).toEqual({ deactivated: false, error: "instance_id not found." });
  });

  it("matches keys case-insensitively and returns documented errors", async () => {
    const { slug } = await setupSeller("err");
    const ip = "203.0.113.11";
    const upper = await licensePost(
      slug,
      "activate",
      { license_key: "A1B2C3D4-E5F6-7890-ABCD-EF1234567890", instance_name: "Case" },
      ip,
    );
    expect(upper.status).toBe(200);
    const upperJson = await upper.json();
    expect(upperJson.license_key.key).toBe("a1b2c3d4-e5f6-7890-abcd-ef1234567890");

    const unknown = await licensePost(slug, "validate", { license_key: "missing" }, ip);
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ valid: false, error: "license_key not found." });

    const badInstance = await licensePost(
      slug,
      "validate",
      { license_key: "38b1460a-5104-4067-a91d-77b872934d51", instance_id: "nope" },
      ip,
    );
    expect(badInstance.status).toBe(404);
    expect(await badInstance.json()).toEqual({ valid: false, error: "instance_id not found." });

    const disabled = await licensePost(
      slug,
      "activate",
      { license_key: "11111111-2222-4333-8444-555555555555", instance_name: "X" },
      ip,
    );
    expect(disabled.status).toBe(400);
    expect((await disabled.json()).error).toBe("This license key is disabled.");

    const expired = await licensePost(
      slug,
      "validate",
      { license_key: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" },
      ip,
    );
    expect(expired.status).toBe(400);
    expect((await expired.json()).error).toBe("This license key is expired.");

    const missing = await licensePost(slug, "activate", { instance_name: "X" }, ip);
    expect(missing.status).toBe(422);
    expect((await missing.json()).error).toBe("license_key is required.");

    const missingName = await licensePost(
      slug,
      "activate",
      { license_key: "80e15db5-c796-436b-850c-8f9c98a48abe" },
      ip,
    );
    expect(missingName.status).toBe(422);

    const empty = await licensePost(slug, "activate", "", ip);
    expect(empty.status).toBe(422);

    const garbage = await fetch(`${baseUrl()}/s/${slug}/v1/licenses/activate`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": ip,
      },
      body: "{nope",
    });
    expect(garbage.status).toBe(422);

    const longName = await licensePost(
      slug,
      "activate",
      { license_key: "80e15db5-c796-436b-850c-8f9c98a48abe", instance_name: "x".repeat(256) },
      ip,
    );
    expect(longName.status).toBe(422);
  });

  it("enforces activation limits atomically and covers remaining error cases", async () => {
    const { session, slug, productId } = await setupSeller("limit");
    const ip = "203.0.113.12";
    const created = await fetch(`${baseUrl()}/api/app/keys`, {
      method: "POST",
      headers: session.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ product_id: productId, activation_limit: 1 }),
    });
    const createdJson = (await created.json()) as { key: string };
    const first = await licensePost(
      slug,
      "activate",
      { license_key: createdJson.key, instance_name: "One" },
      ip,
    );
    expect(first.status).toBe(200);
    const limited = await licensePost(
      slug,
      "activate",
      { license_key: createdJson.key, instance_name: "Two" },
      ip,
    );
    expect(limited.status).toBe(400);
    const limitedJson = await limited.json();
    expect(limitedJson.error).toBe("This license key has reached the activation limit.");
    expect(limitedJson.license_key).toBeTruthy();
    expect(limitedJson.meta).toBeTruthy();

    const parallelKey = await fetch(`${baseUrl()}/api/app/keys`, {
      method: "POST",
      headers: session.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ product_id: productId, activation_limit: 1 }),
    });
    const parallelJson = (await parallelKey.json()) as { key: string };
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        licensePost(
          slug,
          "activate",
          { license_key: parallelJson.key, instance_name: `P${i}` },
          `203.0.113.${20 + i}`,
        ),
      ),
    );
    const successes = results.filter((r) => r.status === 200);
    expect(successes).toHaveLength(1);

    const keys = await fetch(`${baseUrl()}/api/app/keys?q=80e15db5`, { headers: session.headers() });
    const list = (await keys.json()) as { keys: { id: number }[] };
    await fetch(`${baseUrl()}/api/app/keys/${list.keys[0].id}`, {
      method: "PATCH",
      headers: session.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ subscription_inactive: true }),
    });
    const sub = await licensePost(
      slug,
      "activate",
      { license_key: "80e15db5-c796-436b-850c-8f9c98a48abe", instance_name: "Sub" },
      ip,
    );
    expect(sub.status).toBe(400);
    expect((await sub.json()).error).toBe("This license key's subscription is not active.");
  });

  it("handles CORS, unknown slug, GET, and rate limits", async () => {
    const { slug } = await setupSeller("cross");
    const options = await fetch(`${baseUrl()}/s/${slug}/v1/licenses/activate`, {
      method: "OPTIONS",
      headers: { "x-forwarded-for": "203.0.113.40" },
    });
    expect(options.status).toBeGreaterThanOrEqual(200);
    expect(options.status).toBeLessThan(300);
    expect(options.headers.get("access-control-allow-origin")).toBe("*");

    const unknown = await fetch(`${baseUrl()}/s/does-not-exist/v1/licenses/activate`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "x-forwarded-for": "203.0.113.41",
      },
      body: "license_key=x&instance_name=y",
    });
    expect(unknown.status).toBe(404);
    expect(unknown.headers.get("content-type")).toMatch(/json/);

    const get = await fetch(`${baseUrl()}/s/${slug}/v1/licenses/activate`, {
      headers: { "x-forwarded-for": "203.0.113.42" },
    });
    expect(get.status).toBe(405);
    expect(get.headers.get("allow")).toBe("POST");

    const ip = "198.51.100.9";
    let last = 0;
    for (let i = 0; i < 61; i += 1) {
      const response = await licensePost(slug, "validate", { license_key: "missing-rate" }, ip);
      last = response.status;
      if (i < 60) expect(response.status).not.toBe(429);
    }
    expect(last).toBe(429);
  });
});
