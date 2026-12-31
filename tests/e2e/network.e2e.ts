import { test, expect, type Page } from "@playwright/test";
import { state, type State } from "../../packages/protocol/src/index.ts";

const url = "http://127.0.0.1:5191/";
const join = async (page: Page) => {
  await page.goto(url);
  await page.getByRole("button", { name: "Pridruži se" }).click();
  await expect(page.locator(".network")).toBeVisible({ timeout: 8000 });
};

test("three private clients survive takeover, a lost receipt and reconnect through nine deals", async ({
  browser,
}) => {
  test.setTimeout(320000);
  const pages = await Promise.all(
    [0, 1, 2].map(() => browser.newPage({ viewport: { width: 390, height: 844 } })),
  );
  const snapshots: State[] = [];
  let drop = true,
    attempts = 0;
  const disconnect: Array<() => void> = [];
  let invalid = false;
  try {
    for (const [seat, page] of pages.entries()) {
      await page.routeWebSocket(/socket.io/, (client) => {
        const server = client.connectToServer();
        disconnect[seat] = () => {
          void server.close();
          void client.close();
        };
        client.onMessage((data) => {
          if (typeof data === "string" && data.includes('"game:act"')) attempts++;
          server.send(data);
        });
        server.onMessage((data) => {
          if (typeof data === "string") {
            if (drop && data.startsWith("43")) {
              drop = false;
              return;
            }
            if (data.startsWith('42["table:state"')) {
              const result = state.safeParse(JSON.parse(data.slice(2))[1]);
              if (!result.success || result.data.view.self !== seat) invalid = true;
              else snapshots[seat] = result.data;
            }
          }
          client.send(data);
        });
      });
      await join(page);
    }
    const first = pages[0] as Page;
    const fourth = await browser.newPage();
    const forbidden = await fourth.request.post(`${url}dev/join`, {
      headers: { origin: "http://invalid.test" },
    });
    expect(forbidden.status()).toBe(403);
    await fourth.addInitScript(() => sessionStorage.setItem("kinezi:trial", crypto.randomUUID()));
    await fourth.goto(url);
    await expect(fourth.getByRole("status")).toContainText("Sesija je završena");
    await fourth.getByRole("button", { name: "Pridruži se" }).click();
    await expect(fourth.getByRole("status")).toContainText("pun");
    await fourth.close();
    const popup = first.waitForEvent("popup");
    await first.evaluate(() => {
      window.open("/", "_blank");
    });
    const other = await popup;
    await other.getByText("Preuzmi igru").click({ timeout: 6000 });
    await first.getByText("Preuzmi igru").click({ timeout: 6000 });
    await expect(other.getByText("Preuzmi igru")).toBeVisible();
    await other.close();
    const priorHand = snapshots[0]?.view.hand.slice();
    await first.reload();
    await expect(first.locator(".network")).toBeVisible();
    await expect(first.locator(".connection")).toHaveText("Na mreži");
    expect(snapshots[0]?.view.hand).toEqual(priorHand);
    const starter = snapshots[0]?.view.turn;
    if (starter == null) throw Error("Missing starter");
    const leader = pages[starter] as Page;
    const cards = new Set(snapshots.flatMap((s) => s.view.hand));
    expect(cards.size).toBe(48);
    const offline = (starter + 2) % 3;
    disconnect[offline]?.();
    await expect(leader.locator(".offline")).toHaveCount(1);
    await leader.locator('[data-slot="0"] button').click({ position: { x: 9, y: 10 } });
    await leader.locator(".play").click();
    await expect(leader.locator(".connection")).toHaveText("Šaljem…");
    await expect(leader.locator(".play")).toBeDisabled();
    await expect(leader.locator(".connection")).toHaveText("Na mreži", { timeout: 8000 });
    expect(attempts).toBe(2);
    await expect(leader.locator(".offline")).toHaveCount(0);
    expect(snapshots.every((s) => s.version === 1)).toBe(true);
    const hands = new Map<number, Set<number>>();
    let version = 1;
    for (; version <= 422; version++) {
      const current = snapshots[0];
      if (!current || current.version !== version) throw Error("Missing update");
      const { turn, deal, phase } = current.view;
      if (current.view.mustInclude4H) throw Error("Opening repeated");
      if (turn === null && (deal === 1 || phase === "finished")) {
        for (const tab of pages) {
          await expect(tab.locator(".center-play h1")).toContainText("izlazi!");
          await expect(tab.locator(".pile > div")).toHaveCount(1);
          await expect(tab.locator("dialog")).toHaveCount(0);
        }
      }
      if (phase === "finished") break;
      const actor = pages[turn ?? starter] as Page;
      const selector = turn === null ? "dialog .primary" : turn === starter ? ".play" : ".pass";
      await actor.waitForFunction(
        ([v, action]) => {
          const game = document.querySelector(".network");
          const button = document.querySelector<HTMLButtonElement>(action);
          if (game?.getAttribute("data-version") !== v || !button) return false;
          if (action === ".play" && !document.querySelector(".card-button[aria-pressed=true]")) {
            // Keep the maximum until the final card so every intermediate play can receive passes.
            const low = Math.min(
              ...Array.from(document.querySelectorAll<HTMLElement>("[data-slot]"), (el) =>
                Number(el.dataset.slot),
              ),
            );
            document.querySelector<HTMLButtonElement>(`[data-slot="${low}"] button`)?.click();
            return false;
          }
          if (button.disabled) return false;
          button.click();
          return true;
        },
        [String(version), selector] as const,
        { timeout: 14000 },
      );
      const deadline = Date.now() + 5000;
      while (snapshots.some((s) => s.version !== version + 1)) {
        if (Date.now() > deadline) throw Error(`Missing version ${version + 1}`);
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      const publicParts = snapshots.map((s) => {
        const { hand, self, ...shared } = s.view;
        if (s.view.deal !== deal) hands.delete(self);
        const old = hands.get(self);
        if (old && hand.some((card) => !old.has(card))) throw Error("Foreign card");
        hands.set(self, new Set(hand));
        if (hand.length !== shared.counts[self]) throw Error("Wrong hand size");
        return JSON.stringify(shared);
      });
      expect(new Set(publicParts).size).toBe(1);
      const all = snapshots.flatMap((s) => s.view.hand);
      expect(new Set(all).size).toBe(all.length);
    }
    expect(invalid).toBe(false);
    expect(version).toBe(422);
    for (const page of pages) {
      await expect(page.locator("dialog")).toBeVisible({ timeout: 8500 });
      await expect(page.locator("dialog tfoot td")).toHaveText(
        [0, 1, 2].map((s) => (s === starter ? "0" : "144")),
      );
      await expect(page.locator("dialog .result")).toContainText("Pobednik partije");
    }
  } finally {
    await Promise.all(pages.map((p) => p.close()));
  }
});

test("both opponents see the full house before scoring", async ({ browser }) => {
  const tableId = crypto.randomUUID(),
    matchId = crypto.randomUUID();
  await Promise.all(
    ([1, 2] as const).map(async (self) => {
      const page = await browser.newPage({
        viewport: self === 1 ? { width: 375, height: 667 } : { width: 1366, height: 768 },
      });
      try {
        const finish = state.parse({
          tableId,
          matchId,
          version: 42,
          control: true,
          online: [true, true, true],
          view: {
            players: ["Ana", "Cole", "Petar"],
            self,
            hand: self === 1 ? [10, 11] : [12],
            counts: [0, 2, 1],
            deal: 1,
            dealer: 1,
            phase: "betweenDeals",
            turn: null,
            passed: null,
            mustInclude4H: false,
            top: { seat: 0, kind: "full", cardIds: [0, 1, 2, 4, 5] },
            scores: [{ deal: 1, points: [0, 2, 1] }],
            totals: [0, 2, 1],
            lowest: null,
          },
        });
        await page.addInitScript(() => sessionStorage.setItem("kinezi:trial", crypto.randomUUID()));
        await page.routeWebSocket(/socket.io/, (socket) => {
          socket.onMessage((frame) => {
            if (typeof frame === "string" && frame.startsWith("40")) {
              socket.send('40{"sid":"fixture"}');
              socket.send(`42${JSON.stringify(["table:state", finish])}`);
            }
          });
          socket.send('0{"sid":"fixture","upgrades":[],"pingInterval":25000,"pingTimeout":20000}');
        });
        await page.goto(url);
        await expect(page.locator(".center-play h1")).toHaveText("Kraj deljenja · Ana izlazi!");
        await expect(page.locator(".played")).toContainText("Ful");
        await expect(page.locator(".pile > div")).toHaveCount(5);
        await expect(page.locator(".backs span")).toHaveCount(self === 1 ? 1 : 2);
        await expect(page.locator("dialog")).toHaveCount(0);
        await expect(page.locator("dialog")).toBeVisible({ timeout: 8500 });
        const advance = page.locator("dialog .primary");
        await expect(advance).toBeDisabled();
        const start = Date.now();
        await expect(advance).toBeEnabled({ timeout: 7000 });
        expect(Date.now() - start).toBeGreaterThan(4500);
      } finally {
        await page.close();
      }
    }),
  );
});

test("highest card stays visible and locks play for three seconds", async ({ page }) => {
  const snapshot = state.parse({
    tableId: crypto.randomUUID(),
    matchId: crypto.randomUUID(),
    version: 2,
    control: true,
    online: [true, true, true],
    view: {
      players: ["Ana", "Cole", "Luka"],
      self: 1,
      hand: [4, 5],
      counts: [5, 2, 9],
      deal: 1,
      dealer: 0,
      phase: "lead",
      turn: 1,
      passed: null,
      mustInclude4H: false,
      top: null,
      strongest: [47],
      scores: [],
      totals: [0, 0, 0],
      lowest: null,
    },
  });
  await page.addInitScript(() => sessionStorage.setItem("kinezi:trial", crypto.randomUUID()));
  await page.routeWebSocket(/socket.io/, (socket) => {
    socket.onMessage((frame) => {
      if (typeof frame === "string" && frame.startsWith("40")) {
        socket.send('40{"sid":"fixture"}');
        socket.send(`42${JSON.stringify(["table:state", snapshot])}`);
      }
    });
    socket.send('0{"sid":"fixture","upgrades":[],"pingInterval":25000,"pingTimeout":20000}');
  });
  await page.clock.install();
  await page.goto(url);
  await expect(page.locator(".center-play h1")).toHaveText("Najjača karta");
  await page
    .locator(".card-button")
    .first()
    .click({ position: { x: 8, y: 12 } });
  await expect(page.locator(".play")).toBeDisabled();
  await page.clock.fastForward(1800);
  await expect(page.locator(".pile > div")).toHaveCount(1);
  await expect(page.locator(".play")).toBeDisabled();
  await page.clock.fastForward(1300);
  await expect(page.locator(".pile")).toHaveCount(0);
  await expect(page.locator(".play")).toBeEnabled();
  await expect(page.locator(".pass")).toBeDisabled();
});

const openingState = () =>
  state.parse({
    tableId: crypto.randomUUID(),
    matchId: crypto.randomUUID(),
    version: 0,
    control: true,
    online: [true, true, true],
    view: {
      players: ["Ana", "Cole", "Luka"],
      self: 1,
      hand: [0, 4, 5],
      counts: [5, 3, 9],
      deal: 1,
      dealer: 0,
      phase: "lead",
      turn: 1,
      passed: null,
      mustInclude4H: true,
      top: null,
      scores: [],
      totals: [0, 0, 0],
      lowest: null,
    },
  });

test("two lost receipts trigger a fresh connection with the same move ID", async ({ page }) => {
  const snapshot = openingState();
  const ids: string[] = [];
  let joins = 0;
  await page.addInitScript(() => sessionStorage.setItem("kinezi:trial", crypto.randomUUID()));
  await page.routeWebSocket(/socket.io/, (socket) => {
    socket.onMessage((frame) => {
      if (typeof frame !== "string") return;
      if (frame.startsWith("40")) {
        joins++;
        socket.send('40{"sid":"fixture"}');
        socket.send(`42${JSON.stringify(["table:state", snapshot])}`);
      }
      const packet = /^42(\d+)(\[.*\])$/.exec(frame);
      if (!packet?.[2]) return;
      const [event, move] = JSON.parse(packet[2]);
      if (event !== "game:act") return;
      ids.push(move.actionId);
      if (ids.length === 3)
        socket.send(
          "43" +
            packet[1] +
            JSON.stringify([
              {
                ok: true,
                data: { actionId: move.actionId, matchId: snapshot.matchId, acceptedVersion: 1 },
              },
            ]),
        );
    });
    socket.send('0{"sid":"fixture","upgrades":[],"pingInterval":25000,"pingTimeout":20000}');
  });
  await page.goto(url);
  await page.locator('[data-slot="0"] button').click({ position: { x: 9, y: 10 } });
  await page.locator(".play").click();
  await expect.poll(() => ids.length, { timeout: 11000 }).toBe(3);
  expect(new Set(ids).size).toBe(1);
  expect(joins).toBe(2);
  await expect(page.locator(".connection")).toHaveText("Na mreži");
});
test("turn reminders repeat only for the controller and each accepted move sounds once", async ({
  page,
}) => {
  const snapshot = openingState();
  let publish = () => {};
  await page.addInitScript(`sessionStorage.setItem("kinezi:trial",crypto.randomUUID());window.sounds=[];window.nudges=0;
 const start=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){if(this.buffer.getChannelData(0).some(x=>Math.abs(x)>.01))sounds.push(Math.round(this.buffer.duration*100));return start.apply(this,args)};
 const animate=Element.prototype.animate;
 Element.prototype.animate=function(...args){if(this.matches(".player.self.active"))nudges++;return animate.apply(this,args)};`);
  await page.routeWebSocket(/socket.io/, (socket) => {
    publish = () => socket.send(`42${JSON.stringify(["table:state", snapshot])}`);
    socket.onMessage((frame) => {
      if (typeof frame === "string" && frame.startsWith("40")) {
        socket.send('40{"sid":"fixture"}');
        publish();
      }
    });
    socket.send('0{"sid":"fixture","upgrades":[],"pingInterval":150000,"pingTimeout":20000}');
  });
  await page.clock.install();
  await page.goto(url);
  await page
    .locator(".card-button")
    .first()
    .click({ position: { x: 9, y: 10 } });
  await page.clock.fastForward(15100);
  await page.clock.fastForward(15100);
  expect(await page.evaluate("nudges")).toBe(2);
  await page.getByRole("button", { name: "Isključi zvuk igre" }).click();
  await page.clock.fastForward(15100);
  expect(await page.evaluate("sounds")).toEqual([38, 38]);
  expect(await page.evaluate("localStorage.getItem('kinezi:effects')")).toBe("off");
  await page.getByRole("button", { name: "Uključi zvuk igre" }).click();
  snapshot.version++;
  Object.assign(snapshot.view, {
    phase: "respond",
    turn: 2,
    hand: [4, 5],
    counts: [5, 2, 9],
    mustInclude4H: false,
    top: { seat: 1, kind: "single", cardIds: [0] },
  });
  publish();
  await expect(page.locator(".network")).toHaveAttribute("data-version", "1");
  publish();
  snapshot.version++;
  snapshot.view.turn = 0;
  snapshot.view.passed = 2;
  publish();
  await expect(page.locator(".network")).toHaveAttribute("data-version", "2");
  await page.clock.fastForward(15100);
  expect(await page.evaluate("nudges")).toBe(3);
  await expect.poll(() => page.evaluate("sounds")).toEqual([38, 38, 38, 25, 38]);
});
