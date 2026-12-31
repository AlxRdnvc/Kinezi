import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chromium, expect } from "@playwright/test";
import { migrateDatabase, openDatabase } from "../apps/server/src/db.ts";
import { clubApp } from "../apps/server/src/identity.ts";
import {
  commitMove,
  createTable,
  ready,
  reserveSeat,
  resume,
  start as startGame,
} from "../apps/server/src/store.ts";
import { VoiceBudget } from "../apps/server/src/voice-budget.ts";

const host = "127.0.0.1:5195";
const origin = `http://${host}`;
test("name login, stats, logout and reuse across independent browser sessions", {
  timeout: 90000,
}, async () => {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const db = openDatabase(process.env, schema);

  const app = await clubApp(db, origin);
  const browser = await chromium.launch({
    channel: process.platform === "darwin" ? "chrome" : "chromium",
  });
  const post = (path: string, payload: Record<string, string>, cookie = "", source = origin) =>
    app.inject({
      method: "POST",
      url: `/api/v1/${path}`,
      headers: { host, origin: source, cookie },
      payload,
    });
  try {
    await migrateDatabase(db, schema);
    await app.listen({ host: "127.0.0.1", port: 5195 });
    const owner = await browser.newPage({ viewport: { width: 375, height: 740 } });
    await owner.goto(origin);
    await expect(owner.getByLabel("Ime u igri")).toBeVisible();
    assert(!owner.url().includes("#"));
    assert(await owner.evaluate<boolean>("document.documentElement.scrollWidth <= innerWidth"));
    await owner.getByLabel("Ime u igri").fill("Ana");
    await owner.getByText("Izaberi avatar").click();
    await owner.getByRole("button", { name: "Avatar 15", exact: true }).click();
    await owner.getByRole("button", { name: "Uđi u lobi" }).click();
    await expect(owner.locator(".open-table")).toBeEnabled();
    await expect(owner.locator(".friend img")).toHaveJSProperty("naturalWidth", 160);
    const cookie = (await owner.context().cookies()).find((c) => c.name === "kinezi_name");
    assert(cookie && cookie.expires > Date.now() / 1000 + 360 * 86400);
    await owner.evaluate("navigator.serviceWorker.ready.then(()=>true)");
    await owner.reload();
    for (const key of ["red", "coal", "green"]) {
      await owner.locator(`[data-tone="${key}"]`).click();
      await expect(owner.locator("html")).toHaveAttribute("data-theme", key);
    }
    await owner.getByRole("button", { name: "Vežbaj" }).click();
    await expect(owner.locator(".self strong")).toHaveText("Ana");
    await expect(owner.locator(".opponent .name strong")).toHaveCount(2);
    await expect(owner.locator(".running-score b")).toHaveText(["AN", "AD", "L"]);
    await expect(owner.locator(".running-score span")).toHaveText(["0", "0", "0"]);
    await expect(owner.locator(".player.active")).toHaveCount(1);
    await expect(owner.locator(".card-button")).toHaveCount(16);
    await owner.getByText("U lobi").click();
    await expect(owner.locator(".open-table")).toBeEnabled();
    assert.equal((await db`select count(*)::int as n from game_tables`)[0]?.n, 0);
    await owner.route(
      `${origin}/`,
      (route) =>
        route.request().isNavigationRequest()
          ? route.continue()
          : route.fulfill({
              contentType: "text/html",
              body: '<script src="/assets/index-next.js"></script>',
            }),
      { times: 1 },
    );
    const reload = owner.waitForEvent("domcontentloaded", { timeout: 8000 });
    await owner.evaluate('document.dispatchEvent(new Event("visibilitychange"))');
    await reload;
    await expect(owner.locator(".open-table")).toBeEnabled();
    await owner.context().setOffline(true);
    await owner.reload();
    await expect(owner.getByRole("alert")).toContainText("Nema veze");
    await expect(owner.getByText("Moj profil")).toHaveCount(0);
    await owner.context().setOffline(false);
    await owner.evaluate("window.wallpaper = document.querySelector('.brocade')");
    await owner.getByText("Rang-lista").click();
    assert.ok(
      await owner.evaluate(
        "window.wallpaper && window.wallpaper === document.querySelector('.brocade')",
      ),
    );
    await expect(owner.locator(".club-tabs [aria-current=page]")).toHaveText("Rang-lista");
    await expect(owner.getByText("Ovde će se pojaviti prva završena partija kluba.")).toBeVisible();
    await owner.keyboard.press("Escape");
    assert.equal(
      (await owner.request.get(`${origin}/api/v1/standings?group=radanovici`)).status(),
      403,
    );
    await owner.route("**/api/v1/standings", (route) =>
      route.fulfill({
        json: {
          ok: true,
          data: [
            {
              rank: 1,
              name: "Ana",
              self: true,
              matches: 4,
              wins: 2,
              draws: 0,
              seconds: 1,
              thirds: 1,
              photo: null,
              deals: 5,
              penalties: 75,
            },
            {
              rank: 2,
              name: "Bojan",
              self: false,
              matches: 2,
              wins: 0,
              draws: 0,
              seconds: 1,
              thirds: 1,
              photo: null,
              deals: 5,
              penalties: 40,
            },
          ],
        },
      }),
    );
    await owner.getByText("Rang-lista").click();
    await expect(owner.locator(".club-page .standing")).toHaveCount(2);
    await expect(owner.locator(".mine dd")).toHaveText([
      "4",
      "2",
      "1",
      "1",
      "1,75",
      "50,0%",
      "5",
      "1,25",
      "75",
      "18,75",
    ]);
    await owner.keyboard.press("Escape");
    await owner.getByText("Partije", { exact: true }).click();
    await expect(owner.getByText("Ovde će se pojaviti završene partije kluba.")).toBeVisible();
    await owner.keyboard.press("Escape");
    // Exercise the draw layout independently from the real nine-deal database test.
    await owner.route("**/api/v1/history", (route) =>
      route.fulfill({
        json: {
          ok: true,
          data: [
            {
              id: randomUUID(),
              finishedAt: new Date().toISOString(),
              players: ["Ana", "Bojan", "Cole"],
              scores: Array.from({ length: 9 }, (_, i) => ({
                deal: i + 1,
                points: i % 2 ? [5, 0, 6] : [0, 4, 6],
              })),
              totals: [20, 20, 54],
              lowest: [0, 1],
            },
          ],
        },
      }),
    );
    await owner.getByText("Partije", { exact: true }).click();
    await expect(owner.locator("dialog[open]")).toHaveCount(0);
    await expect(owner.locator(".club-tabs .history-button")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await owner.getByText("Ana · Bojan · Cole").click();
    await expect(owner.locator(".club-page .result")).toHaveText("Nerešeno · Ana i Bojan");
    await expect(owner.locator(".club-page .score-break")).toHaveCount(3);
    await expect(owner.locator(".club-page tbody tr")).toHaveCount(9);
    await expect(owner.locator(".club-page tbody td:first-of-type")).toHaveText([
      "★",
      "5",
      "★",
      "10",
      "★",
      "15",
      "★",
      "20",
      "★",
    ]);
    await expect(owner.locator(".club-page tfoot td")).toHaveText(["20", "20", "54"]);
    await owner.getByText("Nazad na rezultate").click();
    await owner.keyboard.press("Escape");
    await owner.unroute("**/api/v1/history");
    await owner.evaluate(`window.prompts=0;
      dispatchEvent(Object.assign(new Event("beforeinstallprompt",{cancelable:true}),
        {prompt:async()=>{window.prompts++}}))`);
    await owner.locator(".lobby-nav .account-button").click();
    const install = owner.getByRole("button", { name: "Instaliraj aplikaciju" });
    await install.click();
    assert.equal(await owner.evaluate("window.prompts"), 1);
    await install.click();
    await expect(owner.getByText(/adresnoj traci/)).toBeVisible();
    assert.equal(await owner.evaluate("window.prompts"), 1);
    for (const [device, hint] of [
      ["iPhone", /Safariju/],
      ["Android", /meniju ⋮/],
    ] as const) {
      await install.click();
      await owner.evaluate(
        `Object.defineProperty(navigator,"userAgent",{configurable:true,value:"${device}"})`,
      );
      await install.click();
      await expect(owner.getByText(hint)).toBeVisible();
      assert(await owner.evaluate<boolean>("document.documentElement.scrollWidth <= innerWidth"));
    }
    await owner.evaluate('delete navigator.userAgent; dispatchEvent(new Event("appinstalled"))');
    await expect(install).toHaveCount(0);
    await expect(owner.getByText(/KINEZI je instaliran/)).toBeVisible();
    await expect(owner.locator(".club .standing")).toHaveCount(1);
    await expect(owner.locator(".club .mine dd")).toHaveText([
      "4",
      "2",
      "1",
      "1",
      "1,75",
      "50,0%",
      "5",
      "1,25",
      "75",
      "18,75",
    ]);
    await owner.unroute("**/api/v1/standings");
    await owner.locator("input[type=file]").setInputFiles("apps/web/pwa/icon-192.png");
    await expect(owner.getByRole("slider")).toBeVisible();
    await owner.getByRole("slider").fill("1.3");
    await owner.getByRole("button", { name: "Sačuvaj", exact: true }).click();
    await expect(owner.locator(".photo-picker img")).toBeVisible();
    const path = await owner.locator(".photo-picker img").getAttribute("src");
    assert(path);
    assert.equal((await owner.request.get(origin + path)).headers()["content-type"], "image/png");
    await owner.getByText("Lobi", { exact: true }).click();
    await owner.getByText("Vežbaj").click();
    await expect(owner.locator(".self .photo")).toHaveJSProperty("naturalWidth", 160);
    await owner.getByText("U lobi", { exact: true }).click();
    await owner.locator(".lobby-nav .account-button").click();
    await owner.getByText("Ukloni fotografiju").click();
    await expect(owner.getByText("Dodaj fotografiju")).toBeVisible();
    assert.equal((await owner.request.get(origin + path)).status(), 404);
    await owner.getByText("Odjavi se").click();
    assert.equal((await owner.request.get(origin + path)).status(), 401);
    await expect(owner.getByLabel("Ime u igri")).toBeVisible();
    assert.equal((await owner.request.get(`${origin}/api/v1/me`)).status(), 401);
    assert.equal((await post("login", { name: " " })).statusCode, 400);
    assert.equal(
      (await post("login", { name: "Ana" }, "", "https://wrong.invalid")).statusCode,
      403,
    );
    const [a, b] = await Promise.all([
      post("login", { name: "ＡＮＡ" }),
      post("login", { name: " ana " }),
    ]);
    assert.equal(a.json().data.id, b.json().data.id);
    assert.equal(a.json().data.name, "Ana");
    assert.equal((await db`select count(*)::int n from players`)[0]?.n, 1);
    assert.equal((await post("invitations", {})).statusCode, 404);
    assert.equal((await post("sessions/recover", {})).statusCode, 404);
    let status = 0;
    for (let n = 0; n < 41; n++) status = (await post("login", { name: " " })).statusCode;
    assert.equal(status, 429);
    const budget = new VoiceBudget(db);
    assert.equal(await budget.take(2), "ok");
    await db`update voice_budget set reserved_bytes=500000000`;
    assert.equal(await new VoiceBudget(db).take(1), "limit");
  } finally {
    await browser.close();
    await app.close();
    try {
      await db`drop schema if exists ${db(schema)} cascade`;
    } finally {
      await db.end();
    }
  }
});

test("private lobby, seat control, recovery and two distinct votes to abandon", {
  timeout: 300000,
}, async () => {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const db = openDatabase(process.env, schema);

  const app = await clubApp(db, origin);
  const browser = await chromium.launch({
    channel: process.platform === "darwin" ? "chrome" : "chromium",
    args: [
      "--use-fake-device-for-media-stream",

      "--use-fake-ui-for-media-stream",
    ],
  });
  app.get("/next-sw.js", async (_, reply) => {
    const worker = await readFile(new URL("../apps/web/dist/club/sw.js", import.meta.url), "utf8");
    return reply
      .type("application/javascript")
      .send(worker.replace('const version = "', 'const version = "next-'));
  });
  const watchedFrames: string[] = [];
  let cut = false,
    attempts = 0;
  const page = async () => {
    const context = await browser.newContext({ viewport: { width: 375, height: 760 } });
    await context.grantPermissions(["microphone"], { origin });
    await context.addInitScript(`window.testTracks=[];
      window.testPeers=[];
      window.speakers=[];
      window.receivedFrames=0;
      const startAudio=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.buffer?.sampleRate===8000 && this.buffer.getChannelData(0).some(x=>Math.abs(x)>0.005))window.receivedFrames++;
        return startAudio.apply(this,args);
      };
      window.Audio=class extends Audio {
        constructor(){super();window.speakers.push(this);}
      };
      window.RTCPeerConnection=class extends RTCPeerConnection {
        constructor(...args){super(...args);window.testPeers.push(this);}
      };
      const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia=async options=>{
        if(window.denyVoice)throw new DOMException("Denied","NotAllowedError");
        const stream=await capture(options);
        window.testTracks.push(...stream.getTracks());
        return stream;
      };`);
    const tab = await context.newPage();
    await tab.routeWebSocket(/socket.io/, (client) => {
      const server = client.connectToServer();
      let watching = false;
      let acting = false;
      client.onMessage((frame) => {
        if (typeof frame === "string" && frame.includes('"observe":true')) watching = true;
        if (typeof frame === "string" && frame.includes('"game:act"')) {
          acting = true;
          attempts++;
        }
        server.send(frame);
      });
      server.onMessage((frame) => {
        if (watching && typeof frame === "string") watchedFrames.push(frame);
        if (!cut && acting && typeof frame === "string" && frame.startsWith("43")) {
          cut = true;
          void context.setOffline(true);
          void server.close();
          void client.close();
          return;
        }
        client.send(frame);
      });
    });
    tab.setDefaultTimeout(6000);
    return tab;
  };
  try {
    await migrateDatabase(db, schema);
    await app.listen({ host: "127.0.0.1", port: 5195 });
    const owner = await page(),
      b = await page(),
      c = await page(),
      outsider = await page();
    const register = async (p: typeof owner, username: string) => {
      await p.goto(origin);
      await p.getByLabel("Ime u igri").fill(username);
      await p.getByRole("button", { name: "Uđi u lobi" }).click();
      await expect(p.locator(".open-table, #my-table")).toBeVisible();
      await expect(p.locator(".account-button")).toHaveAttribute("data-connected", "true");
    };
    await register(owner, "Cole");
    await expect(owner.locator(".open-table .empty-seat")).toHaveCount(3);
    await owner.locator(".lobby-nav .account-button").click();
    await owner.locator("input[type=file]").setInputFiles("apps/web/pwa/icon-192.png");
    await owner.getByRole("button", { name: "Sačuvaj", exact: true }).click();
    await expect(owner.locator(".photo-picker img")).toHaveJSProperty("naturalWidth", 160);
    await owner.getByText("Lobi", { exact: true }).click();
    await register(b, "Nikola");
    await register(c, "Ana");
    await register(outsider, "Gost");
    const write = async (tab: typeof owner, text: string) => {
      await tab.getByLabel("Napiši poruku").fill(text);
      await tab.getByRole("button", { name: "Pošalji poruku" }).click();
      await expect(tab.getByLabel("Napiši poruku")).toHaveValue("");
    };
    await owner.getByRole("button", { name: "Poruke u lobiju" }).click();
    // Emulate the visual viewport shrinking independently of the layout viewport.
    const keyboard = async (tab: typeof owner, open: boolean) => {
      await tab.evaluate(
        open
          ? 'Object.defineProperty(visualViewport,"height",{value:360,configurable:true})'
          : "delete visualViewport.height",
      );
      await tab.evaluate('visualViewport.dispatchEvent(new Event("resize"))');
    };
    await owner.locator(".chat-sheet input").focus();
    await keyboard(owner, true);
    assert(
      await owner.evaluate(
        'document.querySelector(".chat-heading").getBoundingClientRect().top >= 0 && document.querySelector(".chat-sheet input").getBoundingClientRect().bottom <= 361',
      ),
    );
    await keyboard(owner, false);
    await write(owner, "Hello club 👋");
    await expect(b.locator(".chat-toggle b")).toHaveText("1");
    await b.reload();
    await expect(b.locator(".chat-toggle b")).toHaveText("1");
    await owner.keyboard.press("Escape");
    await b.getByRole("button", { name: "Poruke u lobiju" }).click();
    await expect(b.getByRole("log")).toContainText("Hello club 👋");
    await expect(b.locator(".chat-toggle b")).toHaveCount(0);
    await b.keyboard.press("Escape");
    await expect(owner.locator(".open-table")).toHaveCount(1);
    await expect(owner.locator(".club-tabs button")).toHaveCount(6);
    await expect(owner.locator(".club-tabs .chat-toggle")).toBeVisible();
    await owner.getByText("Rang-lista").click();
    await owner.locator(".board-switch button").last().click();
    await expect(owner.locator(".board-switch button").last()).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(owner.getByText("Ovde će se pojaviti prva završena partija kluba.")).toBeVisible();
    await owner.keyboard.press("Escape");
    await owner.getByRole("button", { name: "Igrači", exact: true }).click();
    await expect(owner.locator(".club-page .roster .friend")).toHaveCount(4);
    await owner.keyboard.press("Escape");
    await expect(owner.locator(".lobby-nav .account-button img")).toHaveJSProperty(
      "naturalWidth",
      160,
    );
    const visitor = await page();
    await register(visitor, "Tea");
    await visitor.getByRole("button", { name: "Novi sto" }).click();
    await b.getByRole("button", { name: "Pridruži se stolu · Tea" }).click();
    await expect(b.getByRole("checkbox")).toBeVisible();
    const oldId = (await visitor.request.get(`${origin}/api/v1/me`).then((r) => r.json())).data.id;
    const deleteURL = `${origin}/api/v1/players/${oldId}`;
    assert.equal(
      (await b.request.delete(deleteURL, { headers: { Origin: origin } })).status(),
      403,
    );
    assert.equal(
      (await owner.request.delete(deleteURL, { headers: { Origin: origin } })).status(),
      409,
    );
    await visitor.goto("about:blank");
    await owner.getByRole("button", { name: "Igrači", exact: true }).click();
    await expect(owner.locator(".roster .friend").filter({ hasText: "Tea" })).toContainText(
      "Van mreže",
    );
    await owner.locator(".roster .friend").filter({ hasText: "Tea" }).click();
    owner.once("dialog", (d) => void d.accept());
    await owner.locator(".erase button").click();
    await expect(owner.locator(".roster .friend").filter({ hasText: "Tea" })).toHaveCount(0);
    await register(visitor, "Tea");
    const rejoined = (await visitor.request.get(`${origin}/api/v1/me`).then((r) => r.json())).data;
    assert.notEqual(rejoined.id, oldId);
    assert.equal(rejoined.photo, null);
    await visitor.close();
    await owner.goBack();
    await owner.locator(".lobby-nav .account-button").click();
    await owner.getByRole("button", { name: "Lobi", exact: true }).click();
    await owner.goBack();
    await expect(owner.locator(".profile")).toBeVisible();
    await owner.locator(".family-admin summary").click();
    const check = owner.locator(".family-admin").getByRole("checkbox", { name: "Nikola" });
    const familyUrl = `${origin}/api/v1/standings?group=radanovici`;
    await check.check();
    await expect.poll(async () => (await b.request.get(familyUrl)).status()).toBe(200);
    assert.equal(
      (
        await b.request.put(`${origin}/api/v1/family`, {
          headers: { Origin: origin },
          data: { id: randomUUID(), family: true },
        })
      ).status(),
      403,
    );
    await check.uncheck();
    await expect.poll(async () => (await b.request.get(familyUrl)).status()).toBe(403);
    await owner.getByText("Lobi", { exact: true }).click();

    await expect(b.getByText("Napusti sto")).toBeVisible();
    await expect(owner.locator(".directory-table")).not.toContainText("Tea");
    await b.goto("about:blank");
    await expect(owner.locator(".directory-table")).toHaveCount(0);
    await b.goto(origin);
    await expect(b.locator(".open-table")).toBeEnabled();
    await owner.locator(".open-table").click();
    await expect(owner.getByText("Napusti sto")).toBeVisible();
    await expect(outsider.locator(".open-table")).toHaveCount(1);
    await outsider.getByRole("button", { name: "Pridruži se stolu · Cole" }).click();
    await expect(owner.getByText("Gost", { exact: true }).last()).toBeVisible();
    await expect(outsider.getByRole("button", { name: "Ukloni igrača · Cole" })).toHaveCount(0);
    await b.getByText("Slobodan sto", { exact: true }).click();
    await expect(c.locator(".directory-table")).toHaveCount(2);
    await expect(c.locator(".open-table")).toHaveCount(1);
    await b.getByRole("button", { name: "Napusti sto" }).click();
    await b.getByRole("button", { name: /Zatvori sto ·/ }).click();
    await expect(c.locator(".directory-table")).toHaveCount(1);
    const [waiting] = await db<
      { id: string; revision: number; target: string }[]
    >`select t.id,t.revision,s.player_id as target from game_tables t join table_seats s on t.id=s.table_id where t.status='waiting' and s.seat=1`;
    assert(waiting);
    const attempt = async (tab: typeof owner, cmd: Record<string, unknown>) =>
      tab.evaluate(
        (command) =>
          new Promise<boolean>((resolve, reject) => {
            const socket = new WebSocket(
              "ws://127.0.0.1:5195/api/v1/socket.io/?EIO=4&transport=websocket",
            );
            const timeout = setTimeout(() => {
              socket.close();
              reject(Error("Missing reply"));
            }, 5000);
            socket.onmessage = ({ data }) => {
              if (data.startsWith("0")) socket.send('40{"protocol":1}');
              if (data.startsWith("40"))
                socket.send(`421${JSON.stringify(["club:command", command])}`);
              if (data.startsWith("431")) {
                clearTimeout(timeout);
                resolve(JSON.parse(data.slice(3))[0].ok);
                socket.close();
              }
            };
          }),
        cmd,
      );
    const remove = {
      type: "remove",
      tableId: waiting.id,
      target: waiting.target,
      revision: waiting.revision,
    };
    assert.equal(await attempt(b, remove), false);
    assert.equal(await attempt(owner, { ...remove, revision: waiting.revision + 1 }), false);
    await owner.getByRole("button", { name: "Ukloni igrača · Gost" }).click();
    await owner.getByRole("button", { name: "Oslobodi mesto" }).click();
    await expect(outsider.getByText(/Domaćin te je uklonio/)).toBeVisible();
    const title = b.locator(".directory-table h3");
    await title.scrollIntoViewIfNeeded();
    const box = await title.boundingBox();
    assert(box);
    await b.mouse.click(box.x + 15, box.y + 10);
    await expect(b.getByRole("checkbox", { name: "Spreman", exact: true })).toBeVisible();
    await c.getByRole("button", { name: "Pridruži se stolu · Cole" }).click();
    await expect(c.getByRole("checkbox", { name: "Spreman", exact: true })).toBeVisible();
    await expect(outsider.locator(".directory-table")).toHaveCount(1);
    await expect(outsider.locator(".directory-table .sit")).toHaveCount(0);
    assert.equal(await attempt(outsider, { type: "sit", tableId: waiting.id }), false);
    await expect(owner.locator(".open-table")).toHaveCount(0);
    await expect(owner.locator(".directory-table")).toHaveCount(0);
    await expect(owner.getByText("Zatvori sto")).toBeVisible();
    assert.equal(await attempt(owner, { type: "create", requestId: randomUUID() }), false);
    await expect(owner.getByRole("button", { name: "Počni partiju" })).toHaveCount(0);
    await owner.getByRole("checkbox", { name: "Spreman" }).click();
    await expect(owner.getByRole("checkbox", { name: "Spreman" })).toBeChecked();
    await Promise.all([b, c].map((tab) => tab.getByRole("checkbox", { name: "Spreman" }).click()));
    await expect(owner.locator(".launch b")).toHaveText("5");
    await b.getByRole("checkbox", { name: "Spreman" }).click();
    await expect(owner.locator(".launch")).toHaveCount(0);
    await owner.locator(".lobby-nav .account-button").click();
    await owner.getByText("Custom poruke").click();
    const fields = owner.locator(".phrase-editor input:not([type=checkbox])");
    for (const [i, text] of ["Pljusaaaaaa!!!!", "Pusti ide sitno", "Bravo"].entries())
      await fields.nth(i).fill(text);
    await owner.locator(".phrase-editor button").click();
    await expect(fields).toHaveCount(0);
    const preferences = async (tab: typeof owner) =>
      (await (await tab.request.get(`${origin}/api/v1/shortcuts`)).json()).data;
    assert.equal(await preferences(b), null);
    assert.deepEqual(await preferences(owner), {
      enabled: true,
      messages: ["Pljusaaaaaa!!!!", "Pusti ide sitno", "Bravo"],
    });
    await b.getByRole("checkbox", { name: "Spreman" }).click();
    for (const n of [5, 4, 3, 2, 1]) await expect(owner.locator(".launch b")).toHaveText(String(n));
    for (const tab of [owner, b, c])
      await expect(tab.locator(".card-button")).toHaveCount(16, { timeout: 9000 });
    await expect(owner.locator(".nav-buttons > button")).toHaveCount(3);
    await expect(owner.locator(".nav-buttons .chat-toggle")).toBeVisible();
    await expect(b.locator(".controls .clear")).toBeVisible();
    await expect(owner.locator(".phrases button")).toHaveText(["PLJ", "PIS", "BRA"]);
    await owner.locator(".phrases button").nth(1).click();
    await expect(b.locator(".opponent .speech")).toHaveText("Pusti ide sitno");
    await expect(owner.locator(".self .speech")).toHaveText("Pusti ide sitno");
    await expect(owner.locator(".ticks i.on")).toHaveCount(1);
    await expect(owner.locator(".ticks i")).toHaveCount(9);
    assert(
      await owner.evaluate<boolean>(`(()=>{
      const element=document.querySelector(".ticks");
      const marks=[...element.children].map(n=>n.getBoundingClientRect());
      const gaps=marks.slice(1).map((item,i)=>item.left-marks[i].right);
      return gaps.every((gap,i)=>i===2||i===5 ? gap>gaps[0]+2 : Math.abs(gap-gaps[0])<1);
    })()`),
    );
    await owner.locator(".nav-buttons > button").nth(1).click();
    await expect(owner.locator("dialog .scores")).toBeVisible();
    await owner.getByRole("button", { name: "Pravila" }).click();
    await expect(owner.locator("dialog .rules")).toBeVisible();
    await owner.keyboard.press("Escape");
    await expect(outsider.locator(".directory-table .seat-score")).toHaveText(["0", "0", "0"]);
    await expect(outsider.locator(".directory-table")).toContainText("1/9");
    const watch = async () => outsider.getByRole("button", { name: "Posmatraj" }).click();
    await watch();
    await expect(outsider.locator(".opponent")).toHaveCount(3);
    await expect(outsider.locator(".card-button,.take,.play,.pass")).toHaveCount(0);
    await expect(owner.locator(".center-play h1 .watch-notice")).toContainText("Gost");
    await write(outsider, "Pozdrav sa tribina");
    await expect(owner.locator(".felt-chat")).toContainText("Pozdrav sa tribina");
    await expect(owner.locator(".watch-notice")).toHaveCount(0, { timeout: 4500 });
    await outsider.getByText("U lobi").click();
    await b.goBack();
    await expect(owner.locator(".player:has(.offline) .avatar")).toHaveCount(1);
    await expect(owner.locator(".player:has(.offline) .avatar")).toHaveCSS("filter", /grayscale/);
    await b.getByText("Otvori partiju").click();
    await expect(b.locator(".card-button")).toHaveCount(16);
    await expect(owner.locator(".player:has(.offline) .avatar")).toHaveCount(0);
    await b.getByText("U lobi").click();
    const voice = async (tab: typeof owner) =>
      tab.getByRole("button", { name: "Razgovor za stolom" }).click();
    const joinVoice = async (tab: typeof owner) => {
      await voice(tab);
      await tab.getByText("Uključi se", { exact: true }).click({ timeout: 20000 });
      await expect(tab.getByText("Isključi mikrofon", { exact: true })).toBeVisible();
    };
    for (const tab of [owner, c]) {
      await joinVoice(tab);
      await tab.keyboard.press("Escape");
    }
    await expect(c.locator(".opponent .photo")).toHaveJSProperty("naturalWidth", 160);
    await voice(owner);
    await owner.getByRole("button", { name: "Isključi sve zvukove" }).click();
    await expect(owner.getByText("Uključi zvuk igre", { exact: true })).toBeVisible();
    await expect(owner.getByText("Isključi mikrofon", { exact: true })).toBeVisible();
    await owner.getByRole("button", { name: "Uključi sve zvukove" }).click();
    await expect(owner.getByText("Isključi zvuk igre", { exact: true })).toBeVisible();
    await expect(owner.locator(".voice-person[data-connected=true]")).toHaveCount(2, {
      timeout: 12000,
    });
    await owner.keyboard.press("Escape");
    for (const tab of [owner, c]) await tab.getByText("U lobi").click();
    // Complete the first game through the real store, then vote through three browser sessions.
    const [original] = await db<
      { id: string; table_id: string }[]
    >`select id,table_id from matches`;
    assert(original);
    const seats = await db<
      { player_id: string }[]
    >`select player_id from table_seats where table_id=${original.table_id} order by seat`;
    const hostId = seats[0]?.player_id;
    assert(hostId);
    const leader = (await resume(db, original.table_id, hostId))?.view.turn;
    assert(leader !== undefined && leader !== null);
    const firstId = seats[leader]?.player_id;
    assert(firstId);
    for (let version = 0; version < 422; version++) {
      const state = await resume(db, original.table_id, firstId);
      assert(state);
      const { turn, deal, hand } = state.view;
      const actor = seats[turn ?? leader]?.player_id;
      assert(actor);
      const action =
        turn === null
          ? { type: "next" }
          : turn === leader
            ? { type: "play", cardIds: [version === 0 ? 0 : Math.min(...hand)] }
            : { type: "pass" };
      assert(
        (
          await commitMove(db, actor, {
            ...action,
            actionId: randomUUID(),
            dealId: deal,
            expectedVersion: version,
            tableId: original.table_id,
            matchId: original.id,
          })
        ).ok,
      );
    }
    await db`update matches set closed_at=now()-interval '50 seconds' where id=${original.id}`;
    await b.reload();
    await expect(b.getByText("Prihvati revanš")).toBeVisible();
    await expect(b.getByText("Prihvati revanš")).toHaveCount(0, { timeout: 12000 });
    await db`update matches set closed_at=now() where id=${original.id}`;
    await b.reload();
    for (const [tab, n] of [
      [owner, 0],
      [b, 1],
      [c, 2],
    ] as const) {
      await expect(tab.getByText(`Revanš · ${n}/3`)).toBeVisible();
      await tab.getByText("Prihvati revanš").click();
    }
    await expect(owner.getByText("Otvori partiju")).toBeVisible();
    const fresh = await resume(db, original.table_id, firstId);
    assert(fresh && fresh.matchId !== original.id && fresh.version === 0);
    await expect(outsider.locator(".directory-table")).toContainText("Partija u toku");
    await expect(outsider.locator(".directory-table")).toContainText("Nikola");
    for (const tab of [owner, b, c]) {
      await tab.getByText("Otvori partiju").click();
      await expect(tab.locator(".card-button")).toHaveCount(16);
      assert(await tab.evaluate<boolean>("document.documentElement.scrollWidth<=innerWidth"));
    }
    await b.evaluate("navigator.serviceWorker.ready.then(()=>true)");
    await b.reload();
    await expect(b.locator(".card-button")).toHaveCount(16);
    await b.evaluate("navigator.serviceWorker.register('/next-sw.js').then(()=>true)");
    await expect
      .poll(
        () =>
          b.evaluate<boolean>(
            "navigator.serviceWorker.controller?.scriptURL.endsWith('/next-sw.js')",
          ),
        { timeout: 6000 },
      )
      .toBe(true);
    assert(
      await b.evaluate<boolean>(
        "navigator.serviceWorker.controller.scriptURL.endsWith('/next-sw.js')",
      ),
    );
    const urls = await b.evaluate<string[]>(
      `(async()=> (await Promise.all((await caches.keys()).map(async name=>(await (await caches.open(name)).keys()).map(req=>req.url)))).flat())()`,
    );
    assert(urls.length > 0);
    for (const url of urls) {
      const parsed = new URL(url);
      assert.equal(parsed.origin, origin);
      assert(!parsed.search && !parsed.hash);
      assert.match(
        parsed.pathname,
        /^\/(index\.html|manifest\.webmanifest|club\.svg|icon-(180|192|512)\.png|assets\/[\w-]+\.(js|css))$/,
      );
    }
    await outsider.goto(owner.url());
    await expect(outsider.getByText("Slobodan sto")).toBeVisible();
    await expect(outsider.locator(".card-button")).toHaveCount(0);
    const denied = await outsider.evaluate<boolean>(`new Promise(resolve=>{
      const ws=new WebSocket("ws://"+location.host+"/api/v1/socket.io/?EIO=4&transport=websocket");
      ws.onmessage=({data})=>{
        if(data.startsWith("0"))ws.send('40{"protocol":1}');
        if(data.startsWith("40"))ws.send('421["voice:join",{"tableId":"${original.table_id}"}]');
        if(data.startsWith("431")){resolve(data==="431[false]");ws.close();}
      };
      setTimeout(()=>{ws.close();resolve(false);},4000);
    })`);
    assert(denied);
    await b.evaluate("window.denyVoice=true");
    await voice(b);
    await b.getByText("Uključi se", { exact: true }).click({ timeout: 20000 });
    await expect(b.getByRole("alert")).toContainText("Dozvoli pristup mikrofonu");
    await b.evaluate("window.denyVoice=false");
    await b.getByText("Uključi se", { exact: true }).click({ timeout: 20000 });
    for (const tab of [owner, c]) await voice(tab);
    for (const tab of [owner, b, c]) {
      await expect(tab.locator(".voice-person[data-connected=true]")).toHaveCount(3, {
        timeout: 12000,
      });
      assert(await tab.evaluate<boolean>("testTracks.length===1"));
    }
    // Verify actual inbound audio streams, independent of roster status.
    for (const tab of [owner, b, c]) {
      await expect
        .poll(
          () =>
            tab.evaluate<boolean>(
              `(async()=>testPeers.length===2&&(await Promise.all(testPeers.map(async pc=>
        [...(await pc.getStats()).values()].some(s=>s.type==="inbound-rtp"&&s.kind==="audio"&&s.packetsReceived>0)
      ))).every(Boolean))()`,
            ),
          { timeout: 10000 },
        )
        .toBe(true);
    }
    for (const tab of [owner, b, c]) {
      await expect
        .poll(
          () =>
            tab.evaluate<boolean>(
              `speakers.length===2 && speakers.every(a=>!a.paused && !a.muted && a.currentTime>0) &&
        testPeers.every(pc=>pc.getConfiguration().iceServers[0].urls.includes("stun:stun.cloudflare.com:3478"))`,
            ),
          { timeout: 10000 },
        )
        .toBe(true);
    }
    // Trigger the offerer's failure handler and require a new ICE generation.
    let restarted = false;
    for (const tab of [owner, b, c]) {
      restarted = await tab.evaluate<boolean>(`(()=>{
        const pc=testPeers.find(p=>p.localDescription.type==="offer");
        if(!pc)return false;
        window.restartPeer=pc;
        window.previousIce=pc.localDescription.sdp.match(/a=ice-ufrag:(.+)/)[1];
        Object.defineProperty(pc,"connectionState",{configurable:true,value:"failed"});
        pc.dispatchEvent(new Event("connectionstatechange"));
        delete pc.connectionState;
        return true;
      })()`);
      if (restarted) {
        await expect
          .poll(
            () =>
              tab.evaluate<boolean>(`restartPeer.signalingState==="stable" && restartPeer.connectionState==="connected" &&
          !restartPeer.localDescription.sdp.includes("a=ice-ufrag:"+previousIce)`),
            { timeout: 12000 },
          )
          .toBe(true);
        break;
      }
    }
    assert(restarted);
    await owner.getByText("Probaj zvuk preko servera").click();
    for (const tab of [owner, b, c]) {
      await expect(
        tab.locator(".voice-person").filter({ hasText: "Preko servera" }).first(),
      ).toBeVisible();
      await expect
        .poll(() => tab.evaluate<boolean>("receivedFrames>1"), { timeout: 9000 })
        .toBe(true);
    }
    assert.equal(await outsider.evaluate<number>("receivedFrames"), 0);
    assert.equal((await db`select count(*)::int n from voice_budget`)[0]?.n, 1);
    await owner.getByText("Isključi mikrofon", { exact: true }).click();
    await expect(b.locator(".voice-person").filter({ hasText: "Cole" })).toContainText(
      "Mikrofon isključen",
    );
    assert(await owner.evaluate<boolean>("!testTracks[0].enabled"));
    await b.getByText("Isključi zvučnike").click();
    assert(await b.evaluate<boolean>("speakers.every(a=>a.muted)"));
    await expect(c.locator(".voice-person").filter({ hasText: "Nikola" })).toContainText(
      "Zvučnici isključeni",
    );
    for (const tab of [owner, b, c]) {
      await tab.getByText("Napusti razgovor").click();
      assert(await tab.evaluate<boolean>("testTracks.every(t=>t.readyState==='ended')"));
      assert(await tab.evaluate<boolean>("testPeers.every(pc=>pc.connectionState==='closed')"));
      await tab.keyboard.press("Escape");
    }
    const hands = await Promise.all(
      [owner, b, c].map((p) =>
        p
          .locator(".card-button")
          .evaluateAll((cards) => cards.map((card) => card.getAttribute("aria-label"))),
      ),
    );
    assert.equal(new Set(hands.flat()).size, 48);
    const first = [owner, b, c][hands.findIndex((h) => h.includes("4 herc"))];
    assert(first);
    await first.getByRole("button", { name: "4 herc" }).click({ position: { x: 9, y: 12 } });
    const sender = first === owner ? b : owner;
    const observer = [owner, b, c].find((tab) => tab !== first && tab !== sender);
    assert(observer);
    const compact = (tab: typeof owner) => tab.locator(".felt button.felt-chat");
    const checkChatLayout = async (played: boolean) => {
      for (const [width, height] of [
        [320, 568],
        [375, 760],
        [844, 390],
        [1366, 768],
      ] as const) {
        await sender.setViewportSize({ width, height });
        await expect(compact(sender)).toBeVisible();
        await expect(sender.locator(".pile > div")).toHaveCount(played ? 1 : 0);
        await expect
          .poll(
            () =>
              sender.evaluate<string>(`(()=>{
                const felt=document.querySelector(".felt").getBoundingClientRect();
                const chat=document.querySelector(".felt-chat");
                const rect=chat.getBoundingClientRect();
                const inside=(r,b)=>r.left>=b.left-1 && r.right<=b.right+1 &&
                  r.top>=b.top-1 && r.bottom<=b.bottom+1;
                if(!inside(rect,felt))return "outside felt";
                const lines=[...chat.querySelectorAll(".felt-line")];
                if(lines.length!==3)return "expected three lines";
                const list=chat.querySelector(".felt-lines");
                const scrollable=${played} && list.scrollHeight>list.clientHeight &&
                  getComputedStyle(list).overflowY==="auto";
                if(!inside(list.getBoundingClientRect(),rect))return "list outside";
                if(scrollable && lines.at(-1).getBoundingClientRect().top>=rect.bottom)return "last message hidden";
                let bottom=scrollable ? -Infinity : rect.top;
                for(const line of lines){
                  const r=line.getBoundingClientRect();
                  if(!r.height || !r.width || (!scrollable && !inside(r,rect)) || r.top<bottom-1 ||
                    line.scrollHeight>line.clientHeight+1)return "clipped or overlapping lines";
                  bottom=r.bottom;
                }
                for(const selector of [".opponent .player",".backs span",".pile > div",".played",".center-play h1"]){
                  for(const element of document.querySelectorAll(selector)){
                    const r=element.getBoundingClientRect();
                    if(r.width && r.height && r.left<rect.right-1 && r.right>rect.left+1 &&
                      r.top<rect.bottom-1 && r.bottom>rect.top+1)return "overlap with "+selector;
                  }
                }
                return "";
              })()`),
            { message: `Table chat at ${width}x${height}, pile present: ${played}` },
          )
          .toBe("");
      }
      await sender.setViewportSize({ width: 375, height: 760 });
    };
    await expect(sender.locator(".quick-chat input")).toBeVisible();
    for (const [width, height] of [
      [375, 760],
      [320, 568],
      [360, 640],
      [360, 800],
      [375, 667],
      [375, 812],
      [390, 844],
      [393, 873],
      [412, 915],
      [430, 932],
      [1024, 1366],
      [1920, 1080],
      [320, 540],
      [675, 678],
      [720, 670],
      [768, 1024],
      [568, 320],
      [844, 390],
      [1024, 768],
      [1366, 768],
    ] as const) {
      await sender.setViewportSize({ width, height });
      const layout = await sender.evaluate<boolean>(`(()=>{
        const box=s=>document.querySelector(s).getBoundingClientRect();
        return box(".rail canvas.upholstery").width>=box(".felt").width && box(".sound-toggle").width>=32 && box(".back").height>=32 &&
          box(".back").right<=box(".progress").left && box(".nav-buttons").right<=innerWidth &&
          box(".quick-chat input").bottom<=innerHeight &&
          box(".quick-chat input").top>=box(".play").bottom &&
          box(".pass").right<=box(".clear,.phrases").left && box(".clear,.phrases").right<=box(".play").left &&
          document.documentElement.scrollWidth<=innerWidth;
      })()`);
      assert(layout, `Table layout at ${width}x${height}`);
    }
    await sender.setViewportSize({ width: 375, height: 760 });
    const railBefore = await sender.locator(".rail").boundingBox();
    await sender.locator(".quick-chat input").focus();
    await keyboard(sender, true);
    assert.deepEqual(await sender.locator(".rail").boundingBox(), railBefore);
    assert(
      await sender.evaluate(
        'document.querySelector(".quick-chat input").getBoundingClientRect().bottom <= 361',
      ),
    );
    await sender.locator(".quick-chat input").fill("Prva poruka");
    await sender.locator(".quick-chat input").press("Enter");
    await expect(sender.locator(".quick-chat input")).not.toBeFocused();
    await keyboard(sender, false);
    await expect(compact(first)).toContainText("Prva poruka");
    await expect(compact(sender)).toContainText(sender === owner ? "Cole" : "Nikola");
    await sender.getByLabel("Napiši poruku").fill("Brza poruka");
    await sender.getByRole("button", { name: "Brzi odgovori" }).click();
    await sender.getByRole("button", { name: "👍" }).click();
    await expect(compact(first)).toContainText("👍");
    await expect(sender.getByLabel("Napiši poruku")).toHaveValue("Brza poruka");
    await sender.getByLabel("Napiši poruku").press("Enter");
    for (const tab of [first, sender]) {
      await expect(compact(tab).locator(".felt-line")).toContainText([
        "Prva poruka",
        "👍",
        "Brza poruka",
      ]);
    }
    await expect(sender.locator(".chat-toggle b")).toHaveCount(0);
    await checkChatLayout(false);
    await compact(sender).click();
    await expect(compact(sender)).toBeHidden();
    await expect(sender.getByRole("log")).toContainText("Brza poruka");
    await expect(sender.getByRole("log")).not.toContainText("Hello club");
    await expect(sender.locator(".table-history:modal")).toHaveCount(1);
    assert(
      await sender.evaluate(
        `document.querySelector(".table-history").getBoundingClientRect().height>=innerHeight-1`,
      ),
    );
    const cards = first.locator(".card-button");
    const source = await cards.first().boundingBox(),
      target = await cards.nth(12).boundingBox();
    assert(source && target);
    const moved = await cards.first().getAttribute("aria-label");
    await first.mouse.move(source.x + 9, source.y + 12);
    await first.mouse.down();
    await first.mouse.move(target.x + 9, target.y + 12, { steps: 12 });
    const sample = "<img src=x onerror=alert(1)> 🎴";
    // Keep the chat preview visible while the other clients reconnect and resize.
    // The observer below tests the actual ten-second expiry independently.
    await sender.clock.setFixedTime(Date.now());
    await write(sender, sample);
    await expect(compact(first).locator(".felt-line")).toHaveCount(3);
    await expect(compact(first).locator(".felt-line")).toContainText(["👍", "Brza poruka", sample]);
    await expect(compact(first)).not.toContainText("Prva poruka");
    await expect(compact(first).locator("img")).toHaveCount(0);
    await expect(first.locator(".chat-toggle b")).toHaveText("4");
    await first.mouse.up();
    await expect(cards.nth(12)).toHaveAttribute("aria-label", String(moved));
    await expect(first.getByRole("button", { name: "4 herc" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(first.locator(".network")).toHaveAttribute("data-version", "0");
    await expect(sender.getByRole("log")).toContainText(sample);
    await expect(sender.locator(".chat-log img")).toHaveCount(0);
    await sender.keyboard.press("Escape");
    await expect(sender.locator(".table-history")).toHaveCount(0);
    await sender.getByLabel("Napiši poruku").fill("Sačuvaj nacrt");
    await sender.locator(".chat-toggle").click();
    await expect(sender.getByRole("log")).toContainText("Prva poruka");
    await sender.locator(".table-history .chat-heading button").click();
    await sender
      .locator(".card-button")
      .first()
      .click({ position: { x: 8, y: 10 } });
    await expect(sender.locator(".table-history")).toHaveCount(0);
    await expect(sender.locator(".card-button").first()).toHaveAttribute("aria-pressed", "true");
    await expect(sender.getByLabel("Napiši poruku")).toHaveValue("Sačuvaj nacrt");
    await expect(compact(sender)).toContainText(sample);
    await outsider.getByRole("button", { name: "Poruke u lobiju" }).click();
    await expect(outsider.getByRole("log")).toContainText("Hello club");
    await expect(outsider.getByRole("log")).not.toContainText(sample);
    for (let i = 0; i < 6; i++) await write(outsider, `Lobby message ${i}`);
    await outsider.getByLabel("Napiši poruku").fill("Rate limited");
    await outsider.getByRole("button", { name: "Pošalji poruku" }).click();
    await expect(outsider.getByRole("alert")).toContainText("Poruka nije potvrđena");
    await expect(outsider.getByRole("log")).not.toContainText("Rate limited");
    await outsider.keyboard.press("Escape");
    await watch();
    await expect(outsider.locator(".watch-seat")).toBeVisible();
    await first.locator(".play").click();
    for (const tab of [owner, b, c])
      await expect(tab.locator(".network")).toHaveAttribute("data-version", "1");
    await expect(first.locator(".connection")).toHaveText("Povezivanje…");
    await first.context().setOffline(false);
    await expect.poll(() => attempts, { timeout: 10000 }).toBe(2);
    await expect(first.locator(".connection")).toHaveText("Na mreži");
    await checkChatLayout(true);
    await sender.clock.setSystemTime(Date.now());
    await expect(outsider.locator(".pile > div")).toHaveCount(1);
    assert(watchedFrames.some((f) => f.includes("table:observe")));
    assert(
      !watchedFrames.some((f) =>
        /table:state|"(hand|hands|self|control|snapshot|initial)":/.test(f),
      ),
    );
    await outsider.getByText("U lobi").click();
    // Simulate a backgrounded third player without advancing socket timers.
    const sent = Date.now();
    await observer.clock.setFixedTime(sent);
    await write(first, "Na redu si!");
    await expect(compact(observer)).toContainText("Na redu si!");
    const resumeAt = async (offset: number) => {
      await observer.clock.setFixedTime(sent + offset);
      await observer.evaluate('document.dispatchEvent(new Event("visibilitychange"))');
    };
    await resumeAt(9000);
    await expect(compact(observer)).toBeVisible();
    await resumeAt(11000);
    await expect(compact(observer)).toHaveCount(0);
    await expect(observer.locator(".chat-toggle b")).toHaveText("5");
    // Keep the simulated time monotonic through the next burst.
    await observer.clock.setFixedTime(sent + 12000);
    await write(first, "Nova poruka");
    await expect(compact(observer)).toContainText("Nova poruka");
    await expect(compact(observer).locator(".felt-line")).toHaveCount(1);
    await owner.locator(".card-button").first().press("Alt+ArrowRight");
    const arranged = await owner
      .locator("[data-slot]")
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-slot")));
    await owner.reload();
    await expect(owner.locator(".network")).toHaveAttribute("data-version", "1");
    assert.deepEqual(
      await owner
        .locator("[data-slot]")
        .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-slot"))),
      arranged,
    );
    const duplicate = await owner.context().newPage();
    await duplicate.goto(owner.url());
    await duplicate.getByText("Preuzmi igru").click({ timeout: 6000 });
    await expect(owner.getByText("Preuzmi igru")).toBeVisible();
    await duplicate.close();
    await expect(owner.getByText("Preuzmi igru")).toHaveCount(0);
    await owner.getByText("U lobi").click();
    await b.getByText("U lobi").click();
    const vote = async (tab: typeof owner) => {
      await tab.getByText("Završi bez pobednika").click();
      await tab.getByText("Potvrdi glas").click();
    };
    await expect(owner.getByText("Završi bez pobednika")).toHaveCount(0);
    await c.locator(".card-button").first().press("Alt+ArrowRight");
    await c.close();
    await vote(owner);
    const sibling = await owner.context().newPage();
    await sibling.goto(origin);
    await expect(sibling.getByText("Povuci glas")).toBeVisible();
    await sibling.close();
    await expect(b.getByText("Jedan igrač je glasao", { exact: false })).toBeVisible();
    await b.reload();
    await expect(b.getByText("Završi bez pobednika")).toBeVisible();
    await expect(owner.getByText("Povuci glas")).toHaveCount(0);
    await vote(owner);
    await expect(b.getByText("Jedan igrač je glasao", { exact: false })).toBeVisible();
    const recovered = await page();
    await register(recovered, "ANA");
    await recovered.getByText("Otvori partiju").click();
    await expect(recovered.locator(".network")).toHaveAttribute("data-version", "1");
    await expect(owner.getByText("Povuci glas")).toHaveCount(0);
    const recoveredHand = await recovered
      .locator(".card-button")
      .evaluateAll((cards) => cards.map((card) => card.getAttribute("aria-label")));
    assert.deepEqual(
      recoveredHand,
      hands[2]?.filter((card) => card !== "4 herc"),
    );
    await recovered.close();
    await vote(b);
    await expect(owner.getByText("Jedan igrač je glasao", { exact: false })).toBeVisible();
    assert.equal(
      (await db`select status from matches where id=${fresh.matchId}`)[0]?.status,
      "playing",
    );
    await vote(owner);
    await expect(owner.locator(".lobby article")).toHaveCount(0);
    await expect(b.locator(".lobby article")).toHaveCount(0);
    await expect(b.getByText("Oba igrača su prihvatila", { exact: false })).toBeVisible();
    const [match] = await db`select status,version from matches where id=${fresh.matchId}`;
    assert.equal(match?.status, "abandoned");
    assert.equal(match?.version, 2);
    await owner.close();
    await expect(b.locator(".friend").filter({ hasText: "Cole" })).toHaveCount(0);
    // Recreate a finished lobby with both other players offline.
    const newTable = async () => {
      const id = await createTable(db, hostId, randomUUID());
      for (const seat of seats) {
        await reserveSeat(db, id, seat.player_id);
        await ready(db, id, seat.player_id, true);
      }
      return id;
    };
    const closed = await newTable();
    await db`update game_tables set status='closed' where id=${closed}`;
    await db`update table_seats set ready=false where table_id=${closed}`;
    await db`insert into matches(table_id,request_id,status,snapshot,closed_at) select ${closed},gen_random_uuid(),'finished',snapshot,now() from matches where id=${original.id}`;
    await b.reload();
    await expect(b.getByText("Prihvati revanš")).toBeVisible();
    await expect(b.locator(".seat-row").filter({ hasText: "Cole" })).toHaveCount(0);
    await b.getByText("Napusti sto", { exact: true }).click();
    await expect(b.locator(".lobby article")).toHaveCount(0);
    const active = await newTable();
    const activeId = await startGame(db, active, hostId, randomUUID());
    await b.reload();
    await expect(b.getByText("Otvori partiju")).toBeVisible();
    b.once("dialog", (dialog) => void dialog.accept());
    await b.getByText("Napusti sto", { exact: true }).click();
    await expect(b.locator(".lobby article")).toHaveCount(0);
    assert.equal(
      (await db`select status from matches where id=${activeId}`)[0]?.status,
      "abandoned",
    );
    const all = await outsider.request.get(`${origin}/api/v1/history`);
    assert.equal((await all.json()).data[0].id, original.id);
    const history = await b.request.get(`${origin}/api/v1/history`);
    const reports = (await history.json()).data;
    assert.equal(reports.length, 1);
    assert.equal(reports[0].id, original.id);
    assert.equal(reports[0].scores.length, 9);
    assert.equal((await db`select count(*)::int n from deal_results`)[0]?.n, 27);
  } finally {
    await browser.close();
    await app.close();
    try {
      await db`drop schema if exists ${db(schema)} cascade`;
    } finally {
      await db.end();
    }
  }
});
