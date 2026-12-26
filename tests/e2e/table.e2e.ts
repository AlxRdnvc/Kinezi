import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const order = (page: Page) =>
  page
    .locator("[data-slot]")
    .evaluateAll((nodes) => nodes.map((n) => Number(n.getAttribute("data-slot"))));

async function openShared(page: Page) {
  await page.goto("/");
  await button(page, "New match").click();
  await page.getByRole("button", { name: "Pass & play" }).click();
  await button(page, "Start match").click();
  await expect(page.locator(".card-button")).toHaveCount(0);
  await button(page, "Show my hand").click();
  await expect(page.locator(".card-button")).toHaveCount(16);
}

for (const [width, height, rows] of [
  [320, 568, 2],
  [360, 640, 2],
  [360, 740, 2],
  [375, 667, 2],
  [568, 320, 1],
  [390, 844, 2],
  [667, 375, 1],
  [844, 390, 1],
  [768, 1024, 2],
  [1366, 768, 1],
  [1920, 1080, 1],
] as const) {
  test(`all controls and cards fit at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openShared(page);
    await expect(page.locator(".backs span")).toHaveCount(32);
    await expect(page.locator(".player.active")).toHaveCount(1);
    const geometry = await page.evaluate(() => {
      const backs = [...document.querySelectorAll(".backs")].map((row) =>
        [...row.children].map((card) => card.getBoundingClientRect().left),
      );
      const slots = [...document.querySelectorAll<HTMLElement>(".slot")];
      const buttons = [...document.querySelectorAll("button")].map((el) =>
        el.getBoundingClientRect(),
      );
      return {
        separated: backs.every((row) => row.every((x, i) => i === 0 || x - (row[i - 1] ?? x) > 4)),
        width: document.documentElement.scrollWidth,
        height: Math.max(...buttons.map((b) => b.bottom)),
        rows: [...new Set(slots.map((el) => el.offsetTop))].map(
          (top) => slots.filter((el) => el.offsetTop === top).length,
        ),
        cardsAccessible: slots.every((el) => {
          const box = el.getBoundingClientRect();
          return document.elementFromPoint(box.x + 10, box.y + 16)?.closest(".slot") === el;
        }),
      };
    });
    expect(geometry.separated).toBe(true);
    expect(geometry.width).toBeLessThanOrEqual(width);
    expect(geometry.height).toBeLessThanOrEqual(height + 1);
    expect(geometry.rows).toEqual(rows === 1 ? [16] : [8, 8]);
    expect(geometry.cardsAccessible).toBe(true);
    await expect(button(page, "Pass")).toBeDisabled();
    await expect(button(page, "Play")).toBeDisabled();
    await button(page, "4 of hearts").click({ position: { x: 10, y: 14 } });
    await expect(button(page, "Play")).toBeEnabled();
  });
}

test("rotation preserves selection, order and access to sort actions", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openShared(page);
  const card = button(page, "4 of hearts");
  await card.press("Space");
  const before = await order(page);
  await card.press(
    (await page.locator(".card-button").first().getAttribute("aria-label")) === "4 of hearts"
      ? "Alt+ArrowRight"
      : "Alt+ArrowLeft",
  );
  const arranged = await order(page);
  expect(arranged).not.toEqual(before);
  await expect(card).toHaveCSS("transition-duration", "0s");
  await button(page, "Sort").click();
  await page.setViewportSize({ width: 568, height: 320 });
  for (const name of ["By rank", "By suit", "Undo reorder"]) {
    await expect(button(page, name)).toBeInViewport({ ratio: 1 });
  }
  await expect(card).toHaveAttribute("aria-pressed", "true");
  expect(await order(page)).toEqual(arranged);
  await button(page, "Undo reorder").press("Tab");
  await expect(button(page, "Sort")).toHaveAttribute("aria-expanded", "false");
  await button(page, "Sort").click();
  await button(page, "Undo reorder").click();
  expect(await order(page)).toEqual(before);
  await expect(button(page, "Play")).toBeEnabled();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("a full house fits between opponents and a blocked store survives handoff", async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Deal the ordered deck so the opening seat can lead a known full house.
    Math.random = () => 0.9999;
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Unavailable");
      },
    });
  });
  await page.setViewportSize({ width: 360, height: 740 });
  await openShared(page);
  const cards = page.locator(".card-button");
  await cards.first().press("Alt+ArrowRight");
  await button(page, "Hide hand").click();
  await button(page, "Show my hand").click();
  expect((await order(page)).slice(0, 2)).toEqual([1, 0]);
  await button(page, "4 of diamonds").click({ position: { x: 8, y: 12 } });
  await expect(page.locator(".feedback")).toContainText("Include the 4 of hearts");
  await expect(button(page, "Play")).toBeDisabled();
  for (const index of [1, 2, 4, 5]) await cards.nth(index).click({ position: { x: 8, y: 12 } });
  await expect(page.locator(".feedback")).toContainText("Full house");
  await button(page, "Play").click();
  await button(page, "Show my hand").click();
  await expect(page.locator(".pile .face")).toHaveCount(5);
  await expect(button(page, "Pass")).toBeEnabled();
  for (const [width, height] of [
    [360, 740],
    [375, 667],
    [568, 320],
    [390, 844],
    [667, 375],
    [744, 700],
    [844, 390],
    [768, 1024],
    [1366, 768],
  ] as const) {
    await page.setViewportSize({ width, height });
    const overlaps = await page.evaluate(() => {
      const bounds = (selector: string) =>
        [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect());
      const backs = bounds(".backs span");
      return bounds(".pile > div").some((card) =>
        backs.some(
          (back) =>
            back.left < card.right &&
            card.left < back.right &&
            back.top < card.bottom &&
            card.top < back.bottom,
        ),
      );
    });
    expect(overlaps, `Pile at ${width}×${height}`).toBe(false);
  }
});

test("non-adjacent toggles, mouse, keyboard, sorts and order after two passes", async ({
  page,
}) => {
  await openShared(page);
  const card = page.locator(".card-button");
  const click = (i: number) => card.nth(i).click({ position: { x: 10, y: 15 } });
  await click(0);
  await click(5);
  await expect(page.locator('[data-slot] [aria-pressed="true"]')).toHaveCount(2);
  await click(5);
  await expect(page.locator('[data-slot] [aria-pressed="true"]')).toHaveCount(1);
  await button(page, "Clear").click();
  const before = await order(page);
  await card.first().dragTo(card.nth(10), {
    sourcePosition: { x: 10, y: 18 },
    targetPosition: { x: 10, y: 18 },
    steps: 10,
  });
  await expect.poll(async () => (await order(page))[10]).toBe(before[0]);
  await expect(button(page, "Play")).toBeDisabled();
  await card.nth(10).press("Alt+ArrowLeft");
  expect((await order(page))[9]).toBe(before[0]);
  await button(page, "Sort").click();
  await button(page, "Undo reorder").press("Enter");
  await expect(button(page, "Sort")).toBeFocused();
  expect((await order(page))[10]).toBe(before[0]);
  await button(page, "Sort").press("Enter");
  await expect(button(page, "Undo reorder")).toHaveCount(0);
  await button(page, "By rank").press("Escape");
  await expect(button(page, "Sort")).toBeFocused();
  await button(page, "Sort").click();
  await button(page, "By rank").click();
  expect(await order(page)).toEqual([...before].sort((a, b) => a - b));
  await button(page, "Sort").click();
  await button(page, "By suit").click();
  const sorted = [...before].sort((a, b) => (a % 4) - (b % 4) || a - b);
  expect(await order(page)).toEqual(sorted);
  await button(page, "Hide hand").click();
  await expect(card).toHaveCount(0);
  await button(page, "Show my hand").click();
  expect(await order(page)).toEqual(sorted);
  await button(page, "4 of hearts").click({ position: { x: 9, y: 14 } });
  await button(page, "Play").click();
  for (let i = 0; i < 2; i++) {
    await expect(card).toHaveCount(0);
    await button(page, "Show my hand").click();
    await button(page, "Pass").click();
  }
  await button(page, "Show my hand").click();
  expect(await order(page)).toEqual(sorted.filter((id) => id !== 0));
  await expect(button(page, "Pass")).toBeDisabled();
});

test.describe("touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("a tap selects, a cross-row drag only reorders", async ({ page }) => {
    await openShared(page);
    const cards = page.locator(".card-button");
    await cards.first().tap({ position: { x: 9, y: 12 } });
    await expect(cards.first()).toHaveAttribute("aria-pressed", "true");
    await button(page, "Clear").tap();
    const before = await order(page);
    const a = await cards.first().boundingBox(),
      b = await cards.nth(12).boundingBox();
    if (!a || !b) throw Error("Missing cards");
    const cdp = await page.context().newCDPSession(page);
    for (let i = 0; i <= 10; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: i === 0 ? "touchStart" : "touchMove",
        touchPoints: [
          { x: a.x + 11 + ((b.x - a.x) * i) / 10, y: a.y + 15 + ((b.y - a.y) * i) / 10 },
        ],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(async () => (await order(page))[12]).toBe(before[0]);
    await expect(cards).toHaveCount(16);
    await expect(page.locator('[data-slot] [aria-pressed="true"]')).toHaveCount(0);
    await button(page, "Sort").tap();
    await button(page, "Undo reorder").tap();
    expect(await order(page)).toEqual(before);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});

test("practice can be played while bots rotate, dialogs pause bot actions", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await expect(page.locator(".player.self.active")).toBeVisible({ timeout: 6000 });
  if (await button(page, "Pass").isEnabled()) await button(page, "Pass").click();
  else {
    await button(page, "4 of hearts").click({ position: { x: 10, y: 10 } });
    await button(page, "Play").click();
  }
  await expect(page.locator(".opponent .active")).toHaveCount(1);
  await expect(button(page, "Play")).toBeDisabled();
  const cards = await order(page);
  await page.locator(".card-button").first().press("Alt+ArrowRight");
  expect((await order(page))[1]).toBe(cards[0]);
  const waiting = await page.locator(".opponent .active").getAttribute("data-seat");
  await button(page, "Scores").click();
  await expect(page.locator("dialog tbody")).toHaveCount(3);
  await page.clock.fastForward(3000);
  expect(await page.locator(".opponent .active").getAttribute("data-seat")).toBe(waiting);
  await page.keyboard.press("Escape");
  await button(page, "Rules").click();
  await expect(page.getByText("How to play")).toBeVisible();
  await button(page, "Close").click();
  await expect(page.locator(".player.self.active")).toBeVisible({ timeout: 6000 });
});

test("a full shared match hides hands on every transition, scores nine deals and restarts", async ({
  page,
}) => {
  test.setTimeout(150000);
  await page.setViewportSize({ width: 390, height: 844 });
  await openShared(page);
  const starter = Number(await page.locator(".self").getAttribute("data-seat"));
  const initialDealer = Number(
    await page.locator(".player:has(.dealer)").getAttribute("data-seat"),
  );
  for (let deal = 1; deal <= 9; deal++) {
    if (deal > 1) await button(page, "Show my hand").click();
    await expect(page.locator(".progress b")).toHaveText(String(deal));
    await expect(page.locator(".self")).toHaveAttribute("data-seat", String(starter));
    await expect(page.locator(".player:has(.dealer)")).toHaveAttribute(
      "data-seat",
      String((initialDealer + deal - 1) % 3),
    );
    // Exercise only visible controls. Each responder voluntarily passes.
    await page.evaluate(async (n) => {
      async function click(selector: string) {
        const control = document.querySelector<HTMLButtonElement>(selector);
        if (!control || control.disabled) throw Error(`Unavailable ${selector}`);
        control.click();
        await new Promise(requestAnimationFrame);
      }
      for (let i = 0; i < 16; i++) {
        await click(i === 0 && n === 1 ? '[data-slot="0"] button' : ".card-button");
        await click(".play");
        if (document.querySelector(".card-button")) throw Error("Exposed hand");
        if (i === 15) break;
        for (let j = 0; j < 2; j++) {
          await click(".handoff .primary");
          await click(".pass");
          if (document.querySelector(".card-button")) throw Error("Exposed hand");
        }
        await click(".handoff .primary");
      }
    }, deal);
    const scores = page.getByRole("dialog");
    const ended = Date.now();
    await expect(page.locator(".center-play h1")).toContainText("finished!");
    await expect(page.locator(".pile > div")).toHaveCount(1);
    await expect(scores).toBeHidden();
    await expect(scores).toBeVisible({ timeout: 8500 });
    expect(Date.now() - ended).toBeGreaterThanOrEqual(5000);
    const totals = [0, 1, 2].map((i) => String(i === starter ? 0 : 16 * deal));
    await expect(scores.locator("tfoot td")).toHaveText(totals);
    if (deal < 9) await scores.getByRole("button", { name: "Next deal" }).click();
  }
  await expect(page.locator("dialog .result")).toContainText("wins the match");
  await page.locator("dialog").getByRole("button", { name: "Play again" }).click();
  await expect(page.locator(".progress b")).toHaveText("1");
  await expect(page.locator(".card-button")).toHaveCount(0);
});
