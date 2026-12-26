import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import serve from "@fastify/static";
import { Server } from "socket.io";
import { type Seat, SEATS } from "@kinezi/engine";
import { auth, control, sync } from "@kinezi/protocol";
import { Table } from "./table.ts";

if (process.env.NODE_ENV === "production" || process.argv[2] !== "--local-table")
  throw Error("Local development only");
const port = Number(process.env.KINEZI_DEV_PORT ?? 5190);
const host = "127.0.0.1";
const origin = `http://${host}:${port}`;
const app = Fastify({ logger: false, bodyLimit: 1024 });
const sessions = new Map<string, Seat>();
const table = new Table();
app.addHook("onRequest", async (req, res) => {
  res.header("Cache-Control", "no-store");
  if (req.headers.host !== `${host}:${port}`) return res.code(403).send();
});
await app.register(serve, {
  root: fileURLToPath(new URL("../../web/dist/network/", import.meta.url)),
  cacheControl: false,
});
app.post("/dev/join", async (req, res) => {
  if (req.headers.origin !== origin) return res.code(403).send();
  const seat = SEATS[sessions.size];
  if (seat === undefined) return res.code(409).send();
  const token = randomUUID();
  sessions.set(token, seat);
  return { protocol: 1, token };
});
const io = new Server(app.server, {
  serveClient: false,
  transports: ["websocket"],
  maxHttpBufferSize: 4096,
  allowRequest: (req, done) =>
    done(null, req.headers.origin === origin && req.headers.host === `${host}:${port}`),
});
io.use((socket, next) => {
  const credentials = auth.safeParse(socket.handshake.auth);
  const seat = credentials.success ? sessions.get(credentials.data.token) : undefined;
  if (seat === undefined) return next(Error("DENIED"));
  socket.data.seat = seat;
  next();
});
function publish() {
  for (const socket of io.sockets.sockets.values())
    socket.emit("table:state", table.project(socket.id));
}
io.on("connection", (socket) => {
  table.connect(socket.id, socket.data.seat);
  socket.on("table:sync", (input: unknown) => {
    if (sync.safeParse(input).data?.tableId === table.tableId)
      socket.emit("table:state", table.project(socket.id));
  });
  socket.on("table:control", (input: unknown) => {
    if (control.safeParse(input).data?.tableId !== table.tableId) return;
    table.take(socket.id);
    publish();
  });
  socket.on("game:act", (input: unknown, answer: unknown) => {
    if (typeof answer !== "function") return;
    const result = table.act(socket.id, input);
    if (result.ok) publish();
    else socket.emit("table:state", table.project(socket.id));
    answer(result);
  });
  socket.on("disconnect", () => {
    table.disconnect(socket.id);
    publish();
  });
  publish();
});
await app.listen({ host, port });
console.log(`Local table at ${origin}`);
