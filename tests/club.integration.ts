import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chromium, expect } from "@playwright/test";
import { migrateDatabase, openDatabase } from "../apps/server/src/db.ts";
import { clubApp, secret } from "../apps/server/src/identity.ts";
import { commitMove, resume } from "../apps/server/src/store.ts";
import { identity, issued } from "../packages/protocol/src/identity.ts";

const host = "127.0.0.1:5195";
const origin = `http://${host}`;
test("private profiles and rotating recovery on independent browser sessions", {
  timeout: 90000,
}, async () => {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const db = openDatabase(process.env, schema);
  const setup = secret();
  const app = await clubApp(db, origin, setup);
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
    await owner.addInitScript(
      "Object.defineProperty(navigator,'share',{value:async data=>{window.shared=data}})",
    );
    await owner.goto(`${origin}/#invite=${setup}`);
    await expect(owner.getByLabel("Display name")).toBeVisible();
    assert(!owner.url().includes("#"));
    assert(await owner.evaluate<boolean>("document.documentElement.scrollWidth <= innerWidth"));
    await owner.getByLabel("Display name").fill("Ana");
    await owner.getByRole("button", { name: "Create profile" }).click();
    await expect(owner.getByText("I saved my code")).toBeVisible();
    await expect(owner.getByRole("button", { name: "Share invitation" })).toHaveCount(0);
    await owner.getByText("I saved my code").click({ timeout: 5000 });
    await owner.evaluate("navigator.serviceWorker.ready.then(()=>true)");
    await owner.context().setOffline(true);
    await owner.reload();
    await expect(owner.getByRole("alert")).toContainText("offline");
    await expect(owner.getByText("My profile")).toHaveCount(0);
    await owner.context().setOffline(false);
    await owner.getByText("Leaderboard").click();
    await expect(owner.getByText("The first completed club match will appear here.")).toBeVisible();
    await owner.keyboard.press("Escape");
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
              draws: 1,
              deals: 5,
              penalties: 75,
            },
            {
              rank: 2,
              name: "Bojan",
              self: false,
              matches: 2,
              wins: 0,
              draws: 1,
              deals: 5,
              penalties: 40,
            },
          ],
        },
      }),
    );
    await owner.getByText("Leaderboard").click();
    await expect(owner.locator("dialog .standing")).toHaveCount(2);
    await expect(owner.locator(".mine dd")).toHaveText([
      "4",
      "2",
      "50.0%",
      "5",
      "1",
      "1",
      "75",
      "18.75",
    ]);
    await owner.keyboard.press("Escape");
    await owner.getByText("Recent matches").click();
    await expect(owner.getByText("Your completed matches will appear here.")).toBeVisible();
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
    await owner.getByText("Recent matches").click();
    await owner.getByText("Ana · Bojan · Cole").click();
    await expect(owner.locator("dialog .result")).toHaveText("Draw · Ana & Bojan");
    await expect(owner.locator("dialog .running td")).toHaveText([
      "5",
      "8",
      "18",
      "15",
      "12",
      "36",
    ]);
    await expect(owner.locator("dialog .subtotal td")).toHaveText([
      "5",
      "8",
      "18",
      "10",
      "4",
      "18",
      "5",
      "8",
      "18",
    ]);
    await expect(owner.locator("dialog tfoot td")).toHaveText(["20", "20", "54"]);
    await owner.getByText("Back to results").click();
    await owner.keyboard.press("Escape");
    await owner.unroute("**/api/v1/history");
    await owner.getByText("My profile").click();
    await expect(owner.locator(".club .standing")).toHaveCount(1);
    await expect(owner.locator(".club .mine dd")).toHaveText([
      "4",
      "2",
      "50.0%",
      "5",
      "1",
      "1",
      "75",
      "18.75",
    ]);
    await owner.unroute("**/api/v1/standings");
    await owner.getByText("Create invitation").click({ timeout: 5000 });
    const link = await owner.getByLabel("New invitation").inputValue({ timeout: 5000 });
    await owner.getByRole("button", { name: "Share invitation" }).click();
    assert.deepEqual(await owner.evaluate("window.shared"), { url: link });
    assert(await owner.evaluate<boolean>("document.documentElement.scrollWidth <= innerWidth"));
    const cookie = (await owner.context().cookies()).find((c) => c.name === "kinezi_club");
    assert(cookie?.httpOnly && cookie.sameSite === "Lax");
    const session = `kinezi_club=${cookie.value}`;
    const profile = { name: "Luka", invite: link.split("#invite=")[1] ?? "" };
    assert.equal((await post("profiles", { ...profile, invite: setup })).statusCode, 403);
    assert.equal(
      (await post("profiles", profile, "", "https://untrusted.invalid")).statusCode,
      403,
    );
    assert.equal((await post("profiles", { ...profile, name: " ＡＮＡ " })).statusCode, 409);
    const responses = await Promise.all([
      post("profiles", profile),
      post("profiles", { ...profile, name: "Mika" }),
    ]);
    assert.deepEqual(responses.map((r) => r.statusCode).sort(), [200, 403]);
    const accepted = responses.find((r) => r.statusCode === 200);
    assert(accepted);
    const member = identity.parse(accepted.json().data);
    const prior = `kinezi_club=${accepted.cookies[0]?.value}`;
    const issue = async () =>
      issued.parse((await post("invitations", { kind: "club" }, session)).json().data);
    const shared = issued.parse((await post("invitations", { kind: "club" }, prior)).json().data);
    await app.inject({
      method: "DELETE",
      url: `/api/v1/invitations/${shared.id}`,
      headers: { host, origin, cookie: session },
    });
    assert.equal(
      (await post("profiles", { name: "Invited", invite: shared.token })).statusCode,
      200,
    );
    assert.equal((await post("profiles", { name: "Again", invite: shared.token })).statusCode, 403);
    const revoked = await issue();
    const remove = await app.inject({
      method: "DELETE",
      url: `/api/v1/invitations/${revoked.id}`,
      headers: { host, origin, cookie: session },
    });
    assert.equal(remove.statusCode, 200);
    assert.equal(
      (await post("profiles", { name: "Someone", invite: revoked.token })).statusCode,
      403,
    );
    const expired = await issue();
    await db`update invitations set expires_at=now()-interval '1 minute' where id=${expired.id}`;
    assert.equal(
      (await post("profiles", { name: "Someone", invite: expired.token })).statusCode,
      403,
    );

    const other = await browser.newPage();
    await other.goto(origin);
    await other.getByText("Recover profile").click({ timeout: 5000 });
    await other.getByLabel("Recovery code").fill(member.recoveryCode);
    await other.getByRole("button", { name: "Recover profile" }).click();
    const replacement = await other.locator(".copy-value input").inputValue({ timeout: 5000 });
    assert(replacement !== member.recoveryCode);
    await other.getByText("I saved my code").click();
    await other.getByText("My profile").click();
    await expect(other.locator(".club-name")).toHaveText(member.player.name);
    const me = (cookie: string) =>
      app.inject({ method: "GET", url: "/api/v1/me", headers: { host, cookie } });
    assert.equal((await me(prior)).statusCode, 401);
    assert.equal(
      (await post("sessions/recover", { recoveryCode: member.recoveryCode })).statusCode,
      403,
    );
    await other.getByText("Sign out", { exact: true }).click();
    await other.getByText("Sign out", { exact: true }).click();
    await expect(other.locator(".club form")).toBeVisible();
    assert(!(await other.context().cookies()).some((c) => c.name === "kinezi_club"));
    const second = await Promise.all(
      [1, 2].map(() => post("sessions/recover", { recoveryCode: replacement })),
    );
    assert.deepEqual(second.map((r) => r.statusCode).sort(), [200, 403]);
    const secureApp = await clubApp(db, "https://club.invalid");
    try {
      const valid = second.find((r) => r.statusCode === 200);
      assert(valid);
      const credential = identity.parse(valid.json().data).recoveryCode;
      const response = await secureApp.inject({
        method: "POST",
        url: "/api/v1/sessions/recover",
        headers: { host: "club.invalid", origin: "https://club.invalid" },
        payload: { recoveryCode: credential },
      });
      assert.equal(response.statusCode, 200);
      const secureCookie = response.cookies[0];
      assert(secureCookie?.secure && secureCookie.httpOnly && secureCookie.path === "/");
      assert.equal(response.headers["cache-control"], "no-store");
    } finally {
      await secureApp.close();
    }
    await db`update sessions set expires_at=now()-interval '1 minute'`;
    assert.equal((await me(session)).statusCode, 401);
    let status = 0;
    for (let n = 0; n < 11; n++)
      status = (await post("sessions/recover", { recoveryCode: secret() })).statusCode;
    assert.equal(status, 429);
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
  timeout: 100000,
}, async () => {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  const db = openDatabase(process.env, schema);
  const setup = secret();
  const app = await clubApp(db, origin, setup);
  const browser = await chromium.launch({
    channel: process.platform === "darwin" ? "chrome" : "chromium",
    args: [
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
      "--use-fake-ui-for-media-stream",
    ],
  });
  app.get("/next-sw.js", async (_, reply) => {
    const worker = await readFile(new URL("../apps/web/dist/club/sw.js", import.meta.url), "utf8");
    return reply
      .type("application/javascript")
      .send(worker.replace('const version = "', 'const version = "next-'));
  });
  let cut = false,
    attempts = 0;
  const page = async () => {
    const context = await browser.newContext({ viewport: { width: 375, height: 760 } });
    await context.grantPermissions(["microphone"], { origin });
    await context.addInitScript(`window.testTracks=[];
      window.testPeers=[];
      window.speakers=[];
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
      let acting = false;
      client.onMessage((frame) => {
        if (typeof frame === "string" && frame.includes('"game:act"')) {
          acting = true;
          attempts++;
        }
        server.send(frame);
      });
      server.onMessage((frame) => {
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
    const register = async (p: typeof owner, name: string, invite: string) => {
      const r = await p.request.post(`${origin}/api/v1/profiles`, {
        headers: { origin },
        data: { invite, name },
      });
      assert.equal(r.status(), 200);
      const result = identity.parse((await r.json()).data);
      await p.goto(origin);
      await expect(p.getByText("Create table")).toBeEnabled();
      return result;
    };
    const invite = async () => {
      const r = await owner.request.post(`${origin}/api/v1/invitations`, {
        headers: { origin },
        data: { kind: "club" },
      });
      return issued.parse((await r.json()).data).token;
    };
    await register(owner, "Cole", setup);
    await register(b, "Nikola", await invite());
    const third = await register(c, "Ana", await invite());
    await register(outsider, "Guest", await invite());
    const write = async (tab: typeof owner, text: string) => {
      await tab.getByLabel("Write a message").fill(text);
      await tab.getByRole("button", { name: "Send message" }).click();
      await expect(tab.getByLabel("Write a message")).toHaveValue("");
    };
    await owner.getByRole("button", { name: "Lobby chat" }).click();
    await write(owner, "Hello club 👋");
    await expect(b.locator(".chat-toggle b")).toHaveText("1");
    await owner.keyboard.press("Escape");
    await b.getByRole("button", { name: "Lobby chat" }).click();
    await expect(b.getByRole("log")).toContainText("Hello club 👋");
    await expect(b.locator(".chat-toggle b")).toHaveCount(0);
    await b.keyboard.press("Escape");
    await owner.evaluate(
      "Object.defineProperty(navigator,'share',{value:async data=>{window.shared=data}})",
    );
    await owner.getByText("Create table").click();
    await owner.getByText("Create table link").click();
    const link = await owner.getByLabel("Private table link").inputValue();
    await owner.getByRole("button", { name: "Share table link" }).click();
    assert.deepEqual(await owner.evaluate("window.shared"), { url: link });
    assert(await owner.evaluate<boolean>("document.documentElement.scrollWidth <= innerWidth"));
    const guest = await page();
    await guest.goto(link);
    await expect(guest.getByText("You opened a table link")).toBeVisible();
    await expect(guest.getByText(/Ask any club member/)).toBeVisible();
    await guest.getByLabel("Invitation link").fill(link);
    await guest.getByLabel("Display name").fill("Petar");
    await guest.getByRole("button", { name: "Create profile" }).click();
    await expect(guest.getByText(/Paste your personal club invitation/)).toBeVisible();
    await guest.getByLabel("Invitation link").fill(`${origin}/#invite=${await invite()}`);
    await guest.getByRole("button", { name: "Create profile" }).click();
    await guest.getByText("I saved my code").click({ timeout: 5000 });
    await expect(guest.getByRole("button", { name: "Join table" })).toBeEnabled();
    await guest.close();
    await outsider.getByRole("button", { name: "Join Cole’s table" }).click();
    await expect(owner.getByText("Guest", { exact: true }).last()).toBeVisible();
    await expect(outsider.getByRole("button", { name: "Remove Cole" })).toHaveCount(0);
    await b.getByText("Create table", { exact: true }).click();
    await expect(c.locator(".directory-table")).toHaveCount(2);
    await b.getByRole("button", { name: "Close table" }).click();
    await b.getByRole("button", { name: /Close table ·/ }).click();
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
    await owner.getByRole("button", { name: "Remove Guest" }).click();
    await owner.getByRole("button", { name: "Free seat" }).click();
    await expect(outsider.getByText(/The host removed you/)).toBeVisible();
    const title = b.locator(".directory-table h3");
    await title.scrollIntoViewIfNeeded();
    const box = await title.boundingBox();
    assert(box);
    await b.mouse.click(box.x + 15, box.y + 10);
    await expect(b.getByRole("button", { name: "Ready", exact: true })).toBeVisible();
    await c.goto(link);
    await c.getByRole("button", { name: "Join table", exact: true }).click();
    await expect(c.getByRole("button", { name: "Ready", exact: true })).toBeVisible();
    await expect(outsider.locator(".directory-table")).toHaveCount(1);
    await expect(outsider.locator(".directory-table .sit")).toHaveCount(0);
    assert.equal(await attempt(outsider, { type: "sit", tableId: waiting.id }), false);
    const start = owner.getByRole("button", { name: "Start match" });
    await expect(start).toBeDisabled();
    for (const tab of [owner, b, c])
      await tab.getByRole("button", { name: "Ready", exact: true }).click();
    await expect(start).toBeEnabled();
    await start.click();
    await expect(owner.getByText("Open match")).toBeVisible();
    await expect(owner.getByRole("button", { name: /Remove / })).toHaveCount(0);
    const voice = async (tab: typeof owner) =>
      tab.getByRole("button", { name: "Table voice" }).click();
    const joinVoice = async (tab: typeof owner) => {
      await voice(tab);
      await tab.getByText("Join voice", { exact: true }).click({ timeout: 20000 });
      await expect(tab.getByText("Mute microphone", { exact: true })).toBeVisible();
    };
    for (const tab of [owner, c]) {
      await tab.getByText("Open match").click();
      await joinVoice(tab);
      await tab.keyboard.press("Escape");
    }
    await voice(owner);
    await expect(owner.locator(".voice-person[data-connected=true]")).toHaveCount(2, {
      timeout: 12000,
    });
    await owner.keyboard.press("Escape");
    for (const tab of [owner, c]) await tab.getByText("Back to lobby").click();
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
            ? { type: "play", cardIds: [version === 0 ? 0 : hand[0]] }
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
    await b.reload();
    for (const [tab, n] of [
      [owner, 0],
      [b, 1],
      [c, 2],
    ] as const) {
      await expect(tab.getByText(`Rematch · ${n}/3`)).toBeVisible();
      await tab.getByText("Accept rematch").click();
    }
    await expect(owner.getByText("Open match")).toBeVisible();
    const fresh = await resume(db, original.table_id, firstId);
    assert(fresh && fresh.matchId !== original.id && fresh.version === 0);
    await expect(outsider.locator(".directory-table")).toContainText("In play");
    await expect(outsider.locator(".directory-table")).toContainText("Nikola");
    for (const tab of [owner, b, c]) {
      await tab.getByText("Open match").click();
      await expect(tab.locator(".card-button")).toHaveCount(16);
      assert(await tab.evaluate<boolean>("document.documentElement.scrollWidth<=innerWidth"));
    }
    await b.evaluate("navigator.serviceWorker.ready.then(()=>true)");
    await b.reload();
    await expect(b.locator(".card-button")).toHaveCount(16);
    await b.evaluate("navigator.serviceWorker.register('/next-sw.js').then(()=>true)");
    await b.waitForFunction(
      "navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)",
      undefined,
      { timeout: 6000 },
    );
    assert(
      await b.evaluate<boolean>("navigator.serviceWorker.controller.scriptURL.endsWith('/sw.js')"),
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
    await expect(outsider.getByText("Create table")).toBeVisible();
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
    await b.getByText("Join voice", { exact: true }).click({ timeout: 20000 });
    await expect(b.getByRole("alert")).toContainText("Call unavailable");
    await b.evaluate("window.denyVoice=false");
    await b.getByText("Join voice", { exact: true }).click({ timeout: 20000 });
    for (const tab of [owner, c]) await voice(tab);
    for (const tab of [owner, b, c]) {
      await expect(tab.locator(".voice-person[data-connected=true]")).toHaveCount(3, {
        timeout: 12000,
      });
      assert(await tab.evaluate<boolean>("testTracks.length===1"));
    }
    // Verify actual inbound audio streams, independent of roster status.
    for (const tab of [owner, b, c]) {
      await tab.waitForFunction(
        `async()=>testPeers.length===2&&(await Promise.all(testPeers.map(async pc=>
        [...(await pc.getStats()).values()].some(s=>s.type==="inbound-rtp"&&s.kind==="audio"&&s.packetsReceived>0)
      ))).every(Boolean)`,
        undefined,
        { timeout: 10000 },
      );
    }
    for (const tab of [owner, b, c]) {
      await tab.waitForFunction(
        `()=>speakers.length===2 && speakers.every(a=>!a.paused && !a.muted && a.currentTime>0) &&
        testPeers.every(pc=>pc.getConfiguration().iceServers[0].urls.includes("stun:stun.cloudflare.com:3478"))`,
        undefined,
        { timeout: 10000 },
      );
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
    await owner.getByText("Mute microphone", { exact: true }).click();
    await expect(b.locator(".voice-person").filter({ hasText: "Cole" })).toContainText("Muted");
    assert(await owner.evaluate<boolean>("!testTracks[0].enabled"));
    await b.getByText("Silence speakers").click();
    assert(await b.evaluate<boolean>("speakers.every(a=>a.muted)"));
    await expect(c.locator(".voice-person").filter({ hasText: "Nikola" })).toContainText(
      "Speakers off",
    );
    for (const tab of [owner, b, c]) {
      await tab.getByText("Leave voice").click();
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
    const first = [owner, b, c][hands.findIndex((h) => h.includes("4 of hearts"))];
    assert(first);
    await first.getByRole("button", { name: "4 of hearts" }).click({ position: { x: 9, y: 12 } });
    const sender = first === owner ? b : owner;
    await sender.getByRole("button", { name: "Table chat" }).click();
    await expect(sender.getByRole("log")).not.toContainText("Hello club");
    const cards = first.locator(".card-button");
    const source = await cards.first().boundingBox(),
      target = await cards.nth(12).boundingBox();
    assert(source && target);
    const moved = await cards.first().getAttribute("aria-label");
    await first.mouse.move(source.x + 9, source.y + 12);
    await first.mouse.down();
    await first.mouse.move(target.x + 9, target.y + 12, { steps: 12 });
    const sample = "<img src=x onerror=alert(1)> 🎴";
    await write(sender, sample);
    await expect(first.locator(".chat-preview")).toContainText(sample);
    await expect(first.locator(".chat-toggle b")).toHaveText("1");
    await first.mouse.up();
    await expect(cards.nth(12)).toHaveAttribute("aria-label", String(moved));
    await expect(first.getByRole("button", { name: "4 of hearts" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(first.locator(".network")).toHaveAttribute("data-version", "0");
    await expect(sender.getByRole("log")).toContainText(sample);
    await expect(sender.locator(".chat-log img")).toHaveCount(0);
    await sender.keyboard.press("Escape");
    await outsider.getByRole("button", { name: "Lobby chat" }).click();
    await expect(outsider.getByRole("log")).toContainText("Hello club");
    await expect(outsider.getByRole("log")).not.toContainText(sample);
    for (let i = 0; i < 6; i++) await write(outsider, `Lobby message ${i}`);
    await outsider.getByLabel("Write a message").fill("Rate limited");
    await outsider.getByRole("button", { name: "Send message" }).click();
    await expect(outsider.getByRole("alert")).toContainText("Message not confirmed");
    await expect(outsider.getByRole("log")).not.toContainText("Rate limited");
    await first.locator(".play").click();
    for (const tab of [owner, b, c])
      await expect(tab.locator(".network")).toHaveAttribute("data-version", "1");
    await expect(first.locator(".connection")).toHaveText("Reconnecting…");
    await first.context().setOffline(false);
    await expect.poll(() => attempts, { timeout: 10000 }).toBe(2);
    await expect(first.locator(".connection")).toHaveText("Online");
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
    await duplicate.getByText("Take control").click({ timeout: 6000 });
    await expect(owner.getByText("Take control")).toBeVisible();
    await duplicate.close();
    await owner.getByText("Back to lobby").click();
    await b.getByText("Back to lobby").click();
    const vote = async (tab: typeof owner) => {
      await tab.getByText("End without a winner").click();
      await tab.getByText("Confirm my vote").click();
    };
    await expect(owner.getByText("End without a winner")).toHaveCount(0);
    await c.locator(".card-button").first().press("Alt+ArrowRight");
    await c.close();
    await vote(owner);
    const sibling = await owner.context().newPage();
    await sibling.goto(origin);
    await expect(sibling.getByText("Withdraw my vote")).toBeVisible();
    await sibling.close();
    await expect(b.getByText("One player has voted", { exact: false })).toBeVisible();
    await b.reload();
    await expect(b.getByText("End without a winner")).toBeVisible();
    await expect(owner.getByText("Withdraw my vote")).toHaveCount(0);
    await vote(owner);
    await expect(b.getByText("One player has voted", { exact: false })).toBeVisible();
    const recovered = await page();
    const response = await recovered.request.post(`${origin}/api/v1/sessions/recover`, {
      headers: { origin },
      data: { recoveryCode: third.recoveryCode },
    });
    assert.equal(response.status(), 200);
    await recovered.goto(origin);
    await recovered.getByText("Open match").click();
    await expect(recovered.locator(".network")).toHaveAttribute("data-version", "1");
    await expect(owner.getByText("Withdraw my vote")).toHaveCount(0);
    const recoveredHand = await recovered
      .locator(".card-button")
      .evaluateAll((cards) => cards.map((card) => card.getAttribute("aria-label")));
    assert.deepEqual(
      recoveredHand,
      hands[2]?.filter((card) => card !== "4 of hearts"),
    );
    await recovered.close();
    await vote(b);
    await expect(owner.getByText("One player has voted", { exact: false })).toBeVisible();
    assert.equal(
      (await db`select status from matches where id=${fresh.matchId}`)[0]?.status,
      "playing",
    );
    await vote(owner);
    await expect(owner.locator(".lobby article")).toHaveCount(0);
    await expect(b.locator(".lobby article")).toHaveCount(0);
    await expect(b.getByText("Both players agreed", { exact: false })).toBeVisible();
    const [match] = await db`select status,version from matches where id=${fresh.matchId}`;
    assert.equal(match?.status, "abandoned");
    assert.equal(match?.version, 2);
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
