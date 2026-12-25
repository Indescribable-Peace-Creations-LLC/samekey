import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const BASE = process.env.SAMEKEY_BASE_URL?.trim() || "http://127.0.0.1:3000";
const OUT = "/opt/cursor/artifacts";
const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile390", width: 390, height: 844 },
  { name: "mobile375", width: 375, height: 812 },
];

const report = {
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  expectedFailures: [],
  overflow: [],
  steps: [],
};

function note(step, ok, detail = "") {
  report.steps.push({ step, ok, detail });
  console.log(ok ? "PASS" : "FAIL", step, detail);
}

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return;
    } catch {
      // still starting
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("QA server did not start");
}

function attach(page, viewport) {
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      const expected =
        text.includes("status of 404") ||
        text.includes("status of 401") ||
        text.includes("status of 409") ||
        text.includes("status of 400");
      const entry = { viewport, text, url: page.url() };
      if (expected) report.expectedFailures.push(entry);
      else report.consoleErrors.push(entry);
    }
  });
  page.on("pageerror", (err) => {
    report.pageErrors.push({ viewport, text: String(err), url: page.url() });
  });
  page.on("requestfailed", (req) => {
    const failure = req.failure()?.errorText || "request failed";
    const url = req.url();
    const expected =
      failure.includes("net::ERR_ABORTED") &&
      (url.includes("/api/app/export") || url.includes("/samples/") || url.includes("_rsc="));
    const entry = { viewport, status: 0, url, method: req.method(), failure };
    if (expected) report.expectedFailures.push(entry);
    else report.failedRequests.push(entry);
  });
  page.on("response", (res) => {
    const status = res.status();
    if (status >= 400) {
      const url = res.url();
      const expected =
        url.includes("/api/auth/login") ||
        url.includes("/api/auth/signup") ||
        url.includes("/api/app/import/") ||
        status === 401 ||
        status === 404;
      const entry = { viewport, status, url, method: res.request().method() };
      if (expected) report.expectedFailures.push(entry);
      else report.failedRequests.push(entry);
    }
  });
}

async function waitForIdle(page) {
  await page.waitForLoadState("networkidle", { timeout: 15000 });
}

async function checkOverflow(page, viewport, route) {
  await waitForIdle(page);
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  const ok = overflow.scrollWidth <= overflow.clientWidth + 1;
  if (!ok) report.overflow.push({ viewport, route, ...overflow });
  note(`overflow ${viewport} ${route}`, ok, JSON.stringify(overflow));
}

async function shot(page, name) {
  await waitForIdle(page);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
}

async function clickText(page, text, rootSelector = "body") {
  const buttons = page.locator(`${rootSelector} button, ${rootSelector} a`);
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    const match = await button.evaluate((el, needle) => {
      const dialog = el.closest("dialog");
      if (dialog && !dialog.open) return false;
      if (el instanceof HTMLButtonElement && el.disabled) return false;
      if (el.getAttribute("aria-disabled") === "true") return false;
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      return (el.textContent || "").trim().includes(needle);
    }, text);
    if (match) {
      await button.click();
      return true;
    }
  }
  return false;
}

async function clickDialog(page, text) {
  await page.waitForSelector("dialog[open]");
  const clicked = await page.evaluate((label) => {
    const dialog = document.querySelector("dialog[open]");
    if (!dialog) return false;
    const button = [...dialog.querySelectorAll("button")].find((el) =>
      (el.textContent || "").includes(label),
    );
    if (!button) return false;
    button.click();
    return true;
  }, text);
  if (!clicked) throw new Error(`Dialog button not found: ${text}`);
}

async function waitForDialogClosed(page) {
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
}

async function runViewport(browser, viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  attach(page, viewport.name);
  const email = `qa-${viewport.name}-${Date.now()}@example.com`;
  const password = "password1";

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await waitForIdle(page);
  const landing = await page.content();
  note(
    `${viewport.name} landing`,
    landing.includes("$12/mo") && landing.includes("Sign up") && landing.includes("Sign in"),
  );
  await checkOverflow(page, viewport.name, "/");
  await shot(page, `qa_${viewport.name}_landing`);
  await page.keyboard.press("Tab");
  const skipFocused = await page.evaluate(() =>
    (document.activeElement?.textContent || "").includes("Skip to main content"),
  );
  note(`${viewport.name} skip link`, skipFocused);

  await page.goto(`${BASE}/signup`, { waitUntil: "networkidle" });
  await waitForIdle(page);
  await clickText(page, "Show password");
  const passwordVisible = await page.$eval("#password", (el) => el.getAttribute("type") === "text");
  note(`${viewport.name} show password`, passwordVisible);
  await clickText(page, "Hide password");
  await page.fill("#email", `  ${email}  `);
  await page.fill("#password", password);
  await Promise.all([page.waitForURL("**/app"), page.click("button[type=submit]")]);
  await waitForIdle(page);
  note(`${viewport.name} signup valid`, page.url().includes("/app"));
  await checkOverflow(page, viewport.name, "/app");
  await shot(page, `qa_${viewport.name}_overview`);

  const routes = [
    "/",
    "/signup",
    "/login",
    "/app",
    "/app/products",
    "/app/keys",
    "/app/import",
    "/app/export",
    "/app/settings",
  ];
  for (const route of routes) {
    await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
    await checkOverflow(page, viewport.name, route);
    await waitForIdle(page);
    const html = await page.content();
    note(`${viewport.name} footer ${route}`, html.includes("v0.1.0"));
    const main = await page.$("#main-content");
    note(`${viewport.name} main landmark ${route}`, Boolean(main));
  }
  await shot(page, `qa_${viewport.name}_settings`);

  await page.goto(`${BASE}/app/products`, { waitUntil: "networkidle" });
  await page.fill("#name", "Studio App");
  await page.fill("#ls_store_id", "1");
  await page.fill("#ls_product_id", "1");
  await page.fill("#ls_variant_id", "5");
  await page.fill("#product_name", "Example Product");
  await page.fill("#variant_name", "Default");
  await page.click("button[type=submit]");
  await page.waitForFunction(() => document.body.innerText.includes("Studio App"));
  note(`${viewport.name} create product`, true);
  await clickText(page, "Edit product");
  await page.fill("#name", "Studio App Pro");
  await page.click("button[type=submit]");
  await page.waitForFunction(() => document.body.innerText.includes("Studio App Pro"));
  note(`${viewport.name} rename product`, true);
  await shot(page, `qa_${viewport.name}_products`);

  await page.goto(`${BASE}/app/import`, { waitUntil: "networkidle" });
  await clickText(page, "Load sample keys JSON");
  await page.waitForFunction(() => document.querySelector("#content")?.value.includes("license-keys"));
  await page.click("button[type=submit]");
  await page.waitForFunction(() => document.body.innerText.includes("6 will import"));
  note(`${viewport.name} preview keys`, true);
  await clickText(page, "Confirm import");
  await page.waitForFunction(() => document.body.innerText.includes("Imported 6 keys"));
  note(`${viewport.name} confirm keys`, true);

  await clickText(page, "Load sample instances JSON");
  await page.waitForFunction(() =>
    document.querySelector("#content")?.value.includes("license-key-instances"),
  );
  await page.click("button[type=submit]");
  await page.waitForFunction(() => document.body.innerText.includes("2 will import"));
  await clickText(page, "Confirm import");
  await page.waitForFunction(
    () =>
      document.body.innerText.includes("Imported 0 keys, 2 instances") ||
      document.body.innerText.includes("2 instances"),
  );
  note(`${viewport.name} confirm instances`, true);

  await page.fill("#content", "{nope");
  await page.click("button[type=submit]");
  await page.waitForFunction(() => document.body.innerText.includes("could not be parsed"));
  note(`${viewport.name} malformed json preview`, true);
  await shot(page, `qa_${viewport.name}_import`);

  await page.goto(`${BASE}/app/keys`, { waitUntil: "networkidle" });
  await page.fill("#q", "john");
  await clickText(page, "Apply filters");
  await waitForIdle(page);
  await page.selectOption("#status", "disabled");
  await clickText(page, "Apply filters");
  await waitForIdle(page);
  await page.selectOption("#status", "");
  const productFilter = await page.locator("#product option").nth(1).getAttribute("value");
  await page.selectOption("#product", productFilter || "");
  await clickText(page, "Apply filters");
  await waitForIdle(page);
  await clickText(page, "Next page");
  await clickText(page, "Previous page");
  await page.fill("#q", "");
  await page.selectOption("#product", "");
  await page.selectOption("#status", "");
  await clickText(page, "Apply filters");
  await page.waitForFunction(() => document.body.innerText.includes("john@example.com"));
  await checkOverflow(page, viewport.name, "/app/keys");
  await shot(page, `qa_${viewport.name}_keys`);

  const productValue = await page.locator("#product_id option").nth(1).getAttribute("value");
  await page.selectOption("#product_id", productValue || "");
  await page.fill("#customer_name", "<script>alert(1)</script>");
  await page.fill("#customer_email", "xss@example.com");
  await clickText(page, "Create key");
  await page.waitForFunction(() => document.body.innerText.includes("xss@example.com"));
  note(`${viewport.name} create key`, true);

  const href = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("a[href^='/app/keys/']")];
    const match = rows.find((el) =>
      (el.closest("tr, article")?.textContent || "").includes("xss@example.com"),
    );
    return (match || rows[0])?.getAttribute("href") || "";
  });
  await page.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.body.innerText.includes("License key"), { timeout: 10000 });
  await checkOverflow(page, viewport.name, "/app/keys/:id");
  const detailText = await page.evaluate(() => document.body.innerText);
  note(`${viewport.name} key detail`, detailText.includes("License key"));
  const injected = await page.evaluate(() =>
    [...document.scripts].some((script) => (script.textContent || "").includes("alert(1)")),
  );
  note(
    `${viewport.name} script text rendered inert`,
    detailText.includes("<script>alert(1)</script>") && !injected,
  );
  await shot(page, `qa_${viewport.name}_key_detail`);

  await clickText(page, "Copy key");
  await clickText(page, "Disable key");
  await page.waitForFunction(() => document.body.innerText.includes("Enable key"), { timeout: 10000 });
  await clickText(page, "Enable key");
  await page.waitForFunction(() => document.body.innerText.includes("Disable key"), { timeout: 10000 });
  await page.fill("#limit", "3");
  await clickText(page, "Save changes");
  await waitForIdle(page);
  await page.fill("#expiry", "2030-01-01");
  await clickText(page, "Save changes");
  await waitForIdle(page);
  await clickText(page, "Clear expiry");
  await waitForIdle(page);
  const marked = await clickText(page, "Mark subscription inactive");
  note(`${viewport.name} mark subscription inactive click`, marked);
  await page.waitForFunction(() => document.body.innerText.includes("Mark subscription active"), {
    timeout: 10000,
  });
  await clickText(page, "Mark subscription active");
  await page.waitForFunction(() => document.body.innerText.includes("Mark subscription inactive"), {
    timeout: 10000,
  });

  const me = await page.evaluate(async () => (await fetch("/api/app/me")).json());
  const slug = me.seller.slug;
  const activate = await fetch(`${BASE}/s/${slug}/v1/licenses/activate`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: "license_key=80e15db5-c796-436b-850c-8f9c98a48abe&instance_name=QA-Device",
  });
  const activated = await activate.json();
  note(
    `${viewport.name} public activate`,
    activate.status === 200 && activated.activated === true,
    JSON.stringify(activated).slice(0, 180),
  );

  await page.goto(`${BASE}/app/keys`, { waitUntil: "networkidle" });
  await page.fill("#q", "80e15db5-c796-436b-850c-8f9c98a48abe");
  await clickText(page, "Apply filters");
  await page.waitForFunction(() => document.body.innerText.includes("ada@example.com"), {
    timeout: 10000,
  });
  const activatedHref = await page.evaluate(() => {
    const rows = [...document.querySelectorAll("a[href^='/app/keys/']")];
    const match = rows.find((el) =>
      (el.closest("tr, article")?.textContent || "").includes("ada@example.com"),
    );
    return (match || rows[0])?.getAttribute("href") || "";
  });
  await page.goto(`${BASE}${activatedHref}`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.body.innerText.includes("QA-Device"), { timeout: 10000 });
  const deactivated = await clickText(page, "Deactivate instance");
  note(`${viewport.name} deactivate instance click`, deactivated);
  if (deactivated) {
    await clickDialog(page, "Cancel action");
    await waitForDialogClosed(page);
    await clickText(page, "Deactivate instance");
    await clickDialog(page, "Deactivate instance");
    await waitForDialogClosed(page);
    await page.waitForFunction(() => !document.body.innerText.includes("QA-Device"), { timeout: 10000 });
    note(`${viewport.name} deactivate instance`, true);
  }
  await clickText(page, "Reset activations");
  await clickDialog(page, "Cancel action");
  await waitForDialogClosed(page);
  await clickText(page, "Delete key");
  await clickDialog(page, "Cancel action");
  await waitForDialogClosed(page);

  await page.goto(`${BASE}/app/export`, { waitUntil: "networkidle" });
  const exportJson = await page.evaluate(async () => (await fetch("/api/app/export?format=json")).text());
  const exportKeys = await page.evaluate(async () =>
    (await fetch("/api/app/export?format=keys-csv")).text(),
  );
  const exportInst = await page.evaluate(async () =>
    (await fetch("/api/app/export?format=instances-csv")).text(),
  );
  note(`${viewport.name} export json`, exportJson.includes("samekey-export-v1"));
  note(`${viewport.name} export csv`, exportKeys.includes("license") || exportKeys.includes("key"));
  note(`${viewport.name} export instances csv`, exportInst.includes("identifier"));
  await shot(page, `qa_${viewport.name}_export`);

  await page.goto(`${BASE}/app/settings`, { waitUntil: "networkidle" });
  await clickText(page, "Copy base URL");
  await clickText(page, "Copy activate curl");
  await clickText(page, "Copy validate curl");
  await clickText(page, "Copy deactivate curl");
  const settings = await page.content();
  note(`${viewport.name} settings base url`, settings.includes(`/s/${slug}`));

  await page.goto(`${BASE}/missing-page`, { waitUntil: "networkidle" });
  note(`${viewport.name} 404 page`, (await page.content()).includes("Page not found"));
  await checkOverflow(page, viewport.name, "/404");
  await shot(page, `qa_${viewport.name}_404`);

  const logoutResponse = await page.goto(`${BASE}/logout`, { waitUntil: "networkidle" });
  const logoutUrl = page.url();
  note(
    `${viewport.name} logout stays on same host`,
    logoutUrl === `${BASE}/` || logoutUrl === BASE,
    logoutUrl,
  );
  note(`${viewport.name} logout landed`, logoutResponse !== null, logoutUrl);
  await page.goto(`${BASE}/app/keys`, { waitUntil: "networkidle" });
  note(`${viewport.name} signed-out redirect`, page.url().includes("/login"));

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", "wrong-password");
  await clickText(page, "Show password");
  await page.click("button[type=submit]");
  await page.waitForSelector("#login-error", { timeout: 5000 });
  const loginErr = await page.$eval("#login-error", (el) => el.textContent || "");
  const keptEmail = await page.$eval("#email", (el) => el.value);
  note(`${viewport.name} wrong password`, loginErr.includes("incorrect"), loginErr);
  note(`${viewport.name} login keeps email`, keptEmail.includes(email), keptEmail);

  await context.close();
}

await mkdir(OUT, { recursive: true });
await waitForServer();
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  for (const viewport of VIEWPORTS) {
    await runViewport(browser, viewport);
  }
} finally {
  await browser.close();
}

await writeFile(`${OUT}/qa_report.json`, JSON.stringify(report, null, 2));
const failedSteps = report.steps.filter((s) => !s.ok);
const summary = {
  failedSteps: failedSteps.length,
  consoleErrors: report.consoleErrors.length,
  pageErrors: report.pageErrors.length,
  unexpectedNetwork: report.failedRequests.length,
  overflow: report.overflow.length,
  expectedFailures: report.expectedFailures.length,
};
console.log(JSON.stringify(summary, null, 2));
if (failedSteps.length) console.log(JSON.stringify(failedSteps, null, 2));
if (report.consoleErrors.length) console.log(JSON.stringify(report.consoleErrors, null, 2));
if (report.failedRequests.length) console.log(JSON.stringify(report.failedRequests, null, 2));
if (
  failedSteps.length ||
  report.consoleErrors.length ||
  report.pageErrors.length ||
  report.failedRequests.length ||
  report.overflow.length
) {
  process.exit(1);
}
