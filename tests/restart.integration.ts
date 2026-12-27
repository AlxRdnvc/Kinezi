import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { once } from "node:events";
import assert from "node:assert/strict";
import test from "node:test";
import { chromium, expect, type Page } from "@playwright/test";
import { openDatabase } from "../apps/server/src/db.ts";

const url = "http://127.0.0.1:5193";
const schema = `test_${randomUUID().replaceAll("-", "")}`;
const env = {
  ...process.env,
  KINEZI_LOCAL_DB: "1",
  KINEZI_DEV_PORT: "5193",
  KINEZI_SAVED_TRIAL: "1",
  KINEZI_TRIAL_SCHEMA: schema,
};
async function launch() {
  const child = spawn(process.execPath, ["apps/server/src/dev.ts", "--local-table"], {
    env,
    stdio: ["ignore", "pipe", "ignore"],
  });
  const started = await Promise.race([
    once(child.stdout, "data").then(([data]) => String(data).includes(url)),
    once(child, "exit").then(() => false),
  ]);
  if (!started) {
    child.kill();
    throw Error("Trial server failed to start");
  }
  return async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const ended = once(child, "exit");
    child.kill("SIGTERM");
    await ended;
  };
}
const order = (page: Page) =>
  page.locator("[data-slot]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-slot")));
test("the same seats and receipt survive server restart with an unacknowledged play", {
  timeout: 60000,
}, async () => {
  const browser = await chromium.launch({
    channel: process.platform === "darwin" ? "chrome" : "chromium",
  });
  const db = openDatabase(env, schema);
  let stop = async () => {};
  try {
    stop = await launch();
    let suppress = true;
    const players: Page[] = [];
    for (let i = 0; i < 3; i++) {
      const page = await browser.newPage();
      await page.routeWebSocket(/socket.io/, (client) => {
        const server = client.connectToServer();
        server.onMessage((frame) => {
          if (suppress && typeof frame === "string" && frame.startsWith("43")) return;
          client.send(frame);
        });
      });
      await page.goto(url);
      await page.getByText("Pridruži se").click();
      await expect(page.locator(".network")).toHaveAttribute("data-self", String(i));
      await expect(page.locator(".card-button")).toHaveCount(16);
      players.push(page);
    }
    const before = await Promise.all(players.map(order));
    const first = players[before.findIndex((hand) => hand.includes("0"))];
    assert(first);
    await first.locator('[data-slot="0"] button').click({ position: { x: 8, y: 14 } });
    await first.locator(".play").click();
    for (const page of players)
      await expect(page.locator(".network")).toHaveAttribute("data-version", "1");
    await expect(first.locator(".connection")).toHaveText("Šaljem…");
    await stop();
    await expect(first.locator(".connection")).toHaveText("Povezivanje…");
    suppress = false;
    stop = await launch();
    for (const [i, page] of players.entries()) {
      await expect(page.locator(".connection")).toHaveText("Na mreži", { timeout: 12000 });
      await expect(page.locator(".network")).toHaveAttribute("data-self", String(i));
      assert.deepEqual(
        await order(page),
        before[i]?.filter((card) => card !== "0"),
      );
    }
    const responder = players[(players.indexOf(first) + 1) % 3];
    assert(responder);
    // Block the receipt insert after the snapshot update and stop the
    // application process while the transaction still has no COMMIT.
    {
      const lock = await db.reserve();
      try {
        await lock`begin`;
        await lock`lock table match_actions in share mode`;
        await responder.locator(".pass").click();
        let blocked = false;
        for (let i = 0; i < 100; i++) {
          const [waiting] =
            await db`select exists(select 1 from pg_locks where relation='match_actions'::regclass and not granted and mode='RowExclusiveLock') as waiting`;
          if (waiting?.waiting) {
            blocked = true;
            break;
          }
          await sleep(30);
        }
        assert(blocked);
        await stop();
      } finally {
        await lock`rollback`;
        lock.release();
      }
    }
    await expect(responder.locator(".connection")).toHaveText("Povezivanje…");
    assert.equal((await db`select version from matches`)[0]?.version, 1);
    stop = await launch();
    await expect(responder.locator(".connection")).toHaveText("Na mreži", { timeout: 12000 });
    for (const page of players)
      await expect(page.locator(".network")).toHaveAttribute("data-version", "2");
    assert.equal((await db`select count(*)::int n from match_actions`)[0]?.n, 2);
  } finally {
    await browser.close();
    await stop();
    try {
      await db`drop schema if exists ${db(schema)} cascade`;
    } finally {
      await db.end();
    }
  }
});
