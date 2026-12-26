import assert from "node:assert/strict";
import test from "node:test";
import { chromium, expect } from "@playwright/test";

test("public club serves the current PWA and rejects anonymous access", {
  timeout: 150000,
}, async () => {
  const raw = process.env.APP_ORIGIN ?? "";
  assert(URL.canParse(raw), "Set APP_ORIGIN to the public HTTPS origin");
  const url = new URL(raw);
  assert(
    url.protocol === "https:" && raw === url.origin,
    "Use a bare HTTPS origin without paths, credentials, or invitation codes",
  );
  const browser = await chromium.launch({
    channel: process.platform === "darwin" ? "chrome" : "chromium",
  });
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 760 } });
    const health = await page.request.get(`${raw}/healthz`, { maxRedirects: 0, timeout: 90000 });
    assert.equal(health.status(), 200);
    assert.equal((await health.json()).ok, true);
    const me = await page.request.get(`${raw}/api/v1/me`, { maxRedirects: 0 });
    assert.equal(me.status(), 401);
    assert.match(me.headers()["cache-control"] ?? "", /no-store/);
    const manifest = await page.request.get(`${raw}/manifest.webmanifest`, { maxRedirects: 0 });
    assert.equal(manifest.status(), 200);
    const app = await manifest.json();
    assert(app.name === "KINEZI" && app.start_url === "/" && app.display === "standalone");
    await page.goto(raw);
    assert.equal(page.url(), `${raw}/`);
    await expect(page.getByLabel("Display name")).toBeVisible();
    await page.evaluate("navigator.serviceWorker.ready.then(() => true)");
    await page.goto(raw);
    assert(await page.evaluate("!!navigator.serviceWorker.controller"));
    for (const width of [375, 1366]) {
      await page.setViewportSize({ width, height: 760 });
      await expect(page.getByLabel("Display name")).toBeVisible();
      assert(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"));
    }
    const denied = await page.evaluate(`new Promise(resolve => {
      const ws = new WebSocket("wss://" + location.host + "/api/v1/socket.io/?EIO=4&transport=websocket");
      const timer = setTimeout(() => { ws.close(); resolve(false) }, 10000);
      ws.onclose = () => { clearTimeout(timer); resolve(false) };
      ws.onmessage = ({data}) => {
        if (data.startsWith("0")) ws.send('40{"protocol":1}');
        if (data.startsWith("44")) { resolve(data.includes("DENIED")); ws.close() }
      };
    })`);
    assert(denied, "Expected the club to reject an anonymous socket");
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.getByRole("alert")).toContainText("offline");
  } finally {
    await browser.close();
  }
});
