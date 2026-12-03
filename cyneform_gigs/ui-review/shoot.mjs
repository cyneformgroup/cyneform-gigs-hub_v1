import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const BASE = process.env.APP_URL ?? "http://localhost:5173";
const EMAIL = process.env.REVIEW_EMAIL ?? "admin@cyneform.test";
const PASSWORD = process.env.REVIEW_PASSWORD ?? "Review123!";
const WORKER_LOG = process.env.WORKER_LOG ?? "/tmp/cyneform-worker.log";
const OUT = new URL("./", import.meta.url).pathname;

const routes = [
  ["dashboard", "/dashboard"],
  ["gigs", "/gigs"],
  ["crm", "/crm"],
  ["weekly-report", "/reports"],
  ["reports-admin", "/reports/admin"],
  ["points", "/points"],
  ["points-admin", "/points/admin"],
  ["points-rules", "/points/rules"],
  ["compensation", "/compensation"],
  ["compensation-admin", "/compensation/admin"],
  ["bonus", "/rewards/bonus"],
  ["equity", "/rewards/equity"],
  ["users", "/users"],
  ["sources", "/sources"],
  ["training", "/training"],
  ["calendar", "/calendar"],
  ["leave", "/leave"],
  ["privacy", "/privacy"],
  ["data-requests", "/privacy/requests"],
  ["profile", "/profile"],
  ["settings", "/settings"],
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function go(page, path) {
  await page.evaluate((next) => {
    window.history.pushState({}, "", next);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
  await page.waitForURL((url) => url.pathname === path, { timeout: 5_000 }).catch(() => {});
  await sleep(900);
}

function otpCount() {
  try {
    return [...readFileSync(WORKER_LOG, "utf8").matchAll(/one-time verification code is: (\d{6})/g)]
      .length;
  } catch {
    return 0;
  }
}

async function latestOtp(minCount) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const log = readFileSync(WORKER_LOG, "utf8");
      const matches = [...log.matchAll(/one-time verification code is: (\d{6})/g)];
      if (matches.length >= minCount) return matches.at(-1)[1];
    } catch {}
    await sleep(400);
  }
  throw new Error("OTP not found in worker log");
}

async function patchOtp() {
  const key = process.env.BLIND_INDEX_KEY;
  if (!key) return latestOtp(otpCount() + 1);
  const sql = new Bun.SQL(
    `mysql://${encodeURIComponent(process.env.DB_USER)}:${encodeURIComponent(process.env.DB_PASSWORD)}@${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`,
  );
  try {
    const rows =
      await sql`select oc.id from otp_challenges oc join users u on u.id = oc.user_id where u.business_email = ${EMAIL} order by oc.created_at desc limit 1`;
    const id = rows[0]?.id;
    if (!id) throw new Error("OTP challenge not found");
    const hash = createHmac("sha256", key).update(`${id}:123456`).digest("hex");
    await sql`update otp_challenges set otp_hash = UNHEX(${hash}), expires_at = date_add(now(3), interval 5 minute) where id = ${id}`;
    return "123456";
  } finally {
    await sql.end();
  }
}

async function login(page, shoot = true) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('input[name="email"]');
  if (shoot) await page.screenshot({ path: `${OUT}login.png`, fullPage: true });
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForSelector('input[name="code"]', { timeout: 20_000 });
  await sleep(250);
  const code = await patchOtp();
  await page.fill('input[name="code"]', code);
  if (shoot) await page.screenshot({ path: `${OUT}login-otp.png`, fullPage: true });
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20_000 });
  await page.waitForLoadState("domcontentloaded");
  await sleep(800);
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  colorScheme: "dark",
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
});
page.on("response", async (res) => {
  if (res.status() === 401) {
    const body = await res.text().catch(() => "");
    console.log("401", res.url(), body.slice(0, 300));
    errors.push(`401: ${res.url()} ${body.slice(0, 300)}`);
  }
});

await mkdir(OUT, { recursive: true });
await login(page);

const selectedRoutes = process.env.ONLY
  ? routes.filter(([name]) => process.env.ONLY.split(",").includes(name))
  : routes;

for (const [name, path] of selectedRoutes) {
  await go(page, path);
  if (new URL(page.url()).pathname.startsWith("/login")) {
    errors.push(`re-auth at ${path}`);
    await login(page, false);
    await go(page, path);
  }
  if (new URL(page.url()).pathname.startsWith("/login")) {
    throw new Error(`Redirected to login at ${path}`);
  }
  await page.screenshot({ path: `${OUT}${name}.png`, fullPage: true });
  console.log(`captured ${name}`);
}

if (!process.env.ONLY) {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, path] of [
    ["dashboard", "/dashboard"],
    ["gigs", "/gigs"],
    ["crm", "/crm"],
    ["users", "/users"],
  ]) {
    await go(page, path);
    await page.screenshot({ path: `${OUT}${name}-mobile.png`, fullPage: true });
    console.log(`captured ${name}-mobile`);
  }

  await go(page, "/dashboard");
  await sleep(100);
  await page.click('[data-sidebar="trigger"]');
  await sleep(500);
  await page.screenshot({ path: `${OUT}dashboard-mobile-menu.png`, fullPage: true });

  await context.storageState({ path: `${OUT}.auth.json` });
}
await writeFile(
  `${OUT}console-errors.txt`,
  errors.length ? `${errors.join("\n")}\n` : "No console errors.\n",
);

await browser.close();
console.log(`done; ${errors.length} console/page errors`);
