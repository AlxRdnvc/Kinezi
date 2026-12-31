import type { Member } from "@kinezi/protocol/identity";
import {
  type Command,
  type Directory,
  directory,
  type LobbyView,
  lobby,
} from "@kinezi/protocol/lobby";
import { ArrowRight, Bot, Check, Eye, Plus, Trophy, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { Trim } from "../design/Trim.tsx";
import { sr } from "../i18n/sr.ts";
import { LocalTable } from "../local/LocalTable.tsx";
import { Network } from "../network/Network.tsx";
import { Suit } from "../table/Card.tsx";
import { ThemeCards, Wordmark } from "../table/Ornaments.tsx";
import { Chat } from "./Chat.tsx";
import { refreshIfChanged } from "./fresh.ts";
import { History, Results } from "./History.tsx";
import { useNavigation } from "./navigation.ts";
import { QuickTable } from "./Quick.tsx";

import { Stats } from "./Standings.tsx";
import { useVoice } from "./Voice.tsx";
import "./lobby.css";

import { Mini, Players } from "./Players.tsx";

const t = sr.lobby;
export function Lobby({
  member,
  profile,
  expired,
}: {
  member: Member;
  profile: (matches: () => void) => ReactNode;
  expired: () => void;
}) {
  const player = member.id;
  const { route, go, back } = useNavigation();
  const page = route.page;
  const game = page === "play" ? (route.id ?? null) : null;
  const watch = page === "observe" ? route.id : null;
  const [upgrade, setUpgrade] = useState(false);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const workers = navigator.serviceWorker;
    let previous = workers.controller;
    const changed = () => {
      if (previous && previous !== workers.controller) setUpgrade(true);
      previous = workers.controller;
    };
    const check = () => {
      if (document.visibilityState === "visible" && navigator.onLine)
        void workers
          .getRegistration()
          .then((r) => r?.update())
          .catch(() => {});
    };
    workers.addEventListener("controllerchange", changed);
    document.addEventListener("visibilitychange", check);
    return () => {
      workers.removeEventListener("controllerchange", changed);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  const [listings, setListings] = useState<Directory>([]);
  const [data, setData] = useState<LobbyView>();
  const [now, setNow] = useState(Date.now);
  const received = useRef(Date.now());
  const timed = data?.tables.some((row) => row.status === "finished" || !!row.countdown);
  useEffect(() => {
    if (!timed) return;
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 100);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [timed]);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState("");
  useEffect(() => {
    if (!game) refreshIfChanged();
  }, [game]);
  const createRequest = useRef(crypto.randomUUID());

  const socket = useRef<Socket | null>(null);
  useEffect(() => {
    const client = io({
      path: "/api/v1/socket.io",
      auth: { protocol: 1 },
      transports: ["websocket"],
      forceNew: true,
    });
    socket.current = client;
    let waiting: string | undefined;
    client.on("club:lobby", (raw: unknown) => {
      const result = lobby.safeParse(raw);
      if (!result.success) return;
      received.current = Date.now();
      setNow(received.current);
      const started = result.data.tables.find((r) => r.id === waiting && r.status === "playing");
      waiting = result.data.tables.find((r) => r.status === "waiting")?.id;
      if (started) {
        go("play", started.id);
      }
      setData(result.data);
      setConnected(true);
    });
    client.on("club:tables", (raw: unknown) => {
      const parsed = directory.safeParse(raw);
      if (parsed.success) setListings(parsed.data);
    });
    client.on("club:removed", () => setNotice(t.removed));
    client.on("club:abandoned", () => setNotice(t.closed));
    client.on("connect_error", (e) => {
      if (e.message === "DENIED") expired();
    });
    client.on("disconnect", (reason) => {
      setConnected(false);
      if (reason === "io server disconnect") expired();
    });
    return () => {
      client.removeAllListeners();
      client.disconnect();
      socket.current = null;
    };
  }, [expired, go]);

  async function send(cmd: Command) {
    if (!socket.current?.connected || busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const answer = await socket.current.timeout(6000).emitWithAck("club:command", cmd);
      if (!answer?.ok) throw Error();
      if (cmd.type === "create") createRequest.current = crypto.randomUUID();
      setConfirm("");
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }
  const voice = useVoice(socket, player, game, connected);
  const disabled = !connected || busy;
  type Table = LobbyView["tables"][number];
  const seconds = (table: Table) =>
    Math.ceil(((table.remaining ?? 0) + received.current - now) / 1000);
  const leave = (table: Table) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (table.matchId && (table.status === "finished" || window.confirm(sr.departGame)))
          void send({ type: "depart", tableId: table.id, matchId: table.matchId });
      }}
    >
      {t.leave}
    </button>
  );
  function offer(table: Table) {
    const self = table.seats.find((s) => s.id === player);
    if (!self || table.status !== "finished" || seconds(table) <= 0) return null;
    return (
      <div className="lobby-actions rematch-offer">
        <span>{t.rematchCount(table.seats.filter((s) => s.ready).length)}</span>
        <small>
          {sr.remaining} · {seconds(table)} s
        </small>
        {leave(table)}
        <button
          type="button"
          disabled={disabled}
          className={self.ready ? "plain" : "primary"}
          onClick={() =>
            table.matchId &&
            send({
              type: "rematch",
              tableId: table.id,
              matchId: table.matchId,
              revision: table.revision,
              ready: !self.ready,
            })
          }
        >
          {self.ready ? t.withdraw : t.rematch}
        </button>
      </div>
    );
  }
  const current = data?.tables.find((row) => row.id === game);
  if (page === "practice")
    return (
      <QuickTable practice={member.name}>
        <LocalTable name={member.name} photo={member.photo} back={back} />
      </QuickTable>
    );
  if (watch)
    return (
      <QuickTable key={watch}>
        <Network player={player} tableId={watch} back={back} observer />
      </QuickTable>
    );
  if (game)
    return (
      <QuickTable key={game}>
        <Network
          offer={current && offer(current)}
          player={player}
          tableId={game}
          back={back}
          voice={voice.button}
        />
      </QuickTable>
    );
  const online = new Set(data?.online.map((p) => p.id));
  const seated = data?.tables.some((r) => r.status !== "finished" || seconds(r) > 0);
  const others = seated
    ? []
    : listings.filter((row) => !data?.tables.some((table) => table.id === row.id));
  const currentPlayer = data?.online.find((p) => p.id === player);
  const roster = data?.online.map((p) => (
    <div className="friend" key={p.id}>
      <i />
      <Mini photo={p.photo} seat={0} />
      <span title={p.name}>{p.name}</span>
    </div>
  ));
  const account = () => {
    voice.leave();
    go("profile");
  };
  const create = () => send({ type: "create", requestId: createRequest.current });
  const counting = data?.tables.find(
    (r) =>
      r.status === "waiting" &&
      r.countdown !== undefined &&
      r.seats.length === 3 &&
      r.seats.every((s) => s.ready),
  );
  const countDown = counting
    ? Math.max(1, Math.ceil(((counting.countdown ?? 0) + received.current - now) / 1000))
    : 0;
  return (
    <main className="lobby" id="lobby" data-home={page === "home"}>
      <div className="lobby-frame">
        <div className="lobby-nav">
          <Wordmark />
          <ThemeCards />
          {voice.button}

          <button
            type="button"
            className="account-button"
            data-connected={connected}
            aria-label={currentPlayer ? `${t.account} · ${currentPlayer.name}` : t.account}
            onClick={account}
          >
            <Mini photo={member.photo} seat={0} />
          </button>
        </div>
        {upgrade && (
          <button type="button" className="primary" onClick={() => location.reload()}>
            {t.update}
          </button>
        )}
        {page === "home" ? (
          <div className="lobby-grid">
            <aside>
              <h2>
                {t.here} · {data?.online.length ?? 0}
              </h2>
              <div className="guest-list">{roster}</div>
            </aside>
            <section
              aria-label={t.tables}
              data-layout={
                seated || others.length === 0 ? "single" : others.length === 1 ? "pair" : "many"
              }
            >
              {!connected && <p role="status">{sr.connecting}</p>}
              {notice && <p role="status">{notice}</p>}
              {error && <p role="alert">{error}</p>}
              {data?.tables.map((table) => {
                if (table.status === "finished" && seconds(table) <= 0) return null;
                const own = table.host === player;
                const self = table.seats.find((s) => s.id === player);
                const listing = listings.find((r) => r.id === table.id);
                const present = table.seats.filter((s) => online.has(s.id));
                const host = present.find((s) => s.id === table.host) ?? present[0];
                const missing = table.seats.filter((s) => !online.has(s.id));
                const absent = missing.length === 1 ? missing[0] : undefined;
                const exitLabel = own && table.seats.length > 1 ? t.close : t.leave;
                const positions = [0, 1, 2].filter((index) => index !== self?.seat);
                if (self) positions.push(self.seat);
                const id = table.id;

                const target = table.seats.find(
                  (seat) => confirm === `${id}:${table.revision}:${seat.id}`,
                );
                const voted = table.votes.includes(player);
                return (
                  <article id="my-table" key={id} data-state={table.status}>
                    <Trim />
                    <h3>
                      {t.titleFor(host?.name ?? "")}
                      <small>
                        {table.status === "playing" && listing?.deal
                          ? `${sr.deal} ${listing.deal}/9 · `
                          : null}
                        {present.length}/3
                      </small>
                    </h3>
                    {positions.map((index) => {
                      const seat = present.find((s) => s.seat === index);
                      return (
                        <div className="seat-row" key={index}>
                          {seat ? (
                            <div className="seat-portrait">
                              <Mini photo={seat.photo} seat={index} />
                              {seat.ready && table.status !== "playing" && (
                                <i>
                                  <Check />
                                </i>
                              )}
                            </div>
                          ) : (
                            <span className="empty-seat">
                              <Plus />
                            </span>
                          )}
                          <strong title={seat?.name}>
                            {seat && table.status === "playing" && (
                              <b className="seat-score">
                                {listing?.totals?.[present.indexOf(seat)]}
                              </b>
                            )}
                            {seat?.name ?? (table.status === "waiting" ? t.open : t.reserved)}
                          </strong>
                          {own && table.status === "waiting" && seat && seat.id !== player && (
                            <button
                              className="plain remove-seat"
                              type="button"
                              disabled={disabled}
                              aria-label={t.remove(seat.name)}
                              onClick={() => setConfirm(`${id}:${table.revision}:${seat.id}`)}
                            >
                              {t.removeLabel}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {target && own && table.status === "waiting" && (
                      <div className="lobby-actions removal">
                        <p>{t.confirmRemoval(target.name)}</p>
                        <button type="button" onClick={() => setConfirm("")}>
                          {t.hide}
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            send({
                              type: "remove",
                              tableId: id,
                              target: target.id,
                              revision: table.revision,
                            })
                          }
                        >
                          {t.freeSeat}
                        </button>
                      </div>
                    )}
                    {table.status === "finished" && table.matchId ? (
                      offer(table)
                    ) : table.status === "waiting" ? (
                      <>
                        <div className="lobby-actions waiting-controls">
                          <button
                            type="button"
                            className="exit-seat"
                            disabled={disabled}
                            onClick={() => setConfirm(id)}
                          >
                            {exitLabel}
                          </button>
                          <label className="ready-check">
                            <input
                              type="checkbox"
                              aria-label={t.ready}
                              checked={!!self?.ready}
                              disabled={disabled}
                              onChange={(e) =>
                                send({ type: "ready", tableId: id, ready: e.target.checked })
                              }
                            />
                            {t.ready}
                          </label>
                        </div>
                        {confirm === id && (
                          <div className="lobby-actions removal">
                            <button type="button" onClick={() => setConfirm("")}>
                              {t.hide}
                            </button>
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => send({ type: "leave", tableId: id })}
                            >
                              {own ? t.close : t.leave} · <Check />
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="lobby-actions playing-controls">
                          <button
                            type="button"
                            className="primary"
                            disabled={disabled}
                            onClick={() => {
                              go("play", id);
                            }}
                          >
                            {t.play}
                            <ArrowRight />
                          </button>
                          {leave(table)}
                        </div>
                        {absent && absent.id !== player && table.matchId && (
                          <div className="abandon">
                            {!!table.votes.length && <p>{t.voted}</p>}
                            {confirm === id && <p>{t.notice(absent.name)}</p>}
                            {confirm !== id && !voted ? (
                              <button
                                type="button"
                                className="plain"
                                onClick={() => setConfirm(id)}
                              >
                                {t.end}
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={disabled}
                                  onClick={() =>
                                    table.matchId &&
                                    send({
                                      type: "vote",
                                      tableId: id,
                                      matchId: table.matchId,
                                      version: table.version,
                                      absent: absent.id,
                                      confirm: !voted,
                                    })
                                  }
                                >
                                  {voted ? t.cancel : t.confirm}
                                </button>
                                {!voted && (
                                  <button
                                    type="button"
                                    className="plain"
                                    onClick={() => setConfirm("")}
                                  >
                                    {t.hide}
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </article>
                );
              })}
              {others.map(({ id, names, photos, status, deal, totals }) => {
                const host = names[0] ?? "";
                const open = status === "waiting" && names.length < 3;
                return (
                  <article key={id} className="directory-table" data-state={status}>
                    <Trim />
                    <h3>
                      {t.titleFor(host)}
                      <small>{names.length}/3</small>
                    </h3>
                    {[0, 1, 2].map((index) => (
                      <div key={index} className="seat-row">
                        {names[index] ? (
                          <Mini photo={photos?.[index]} seat={index} />
                        ) : (
                          <span className="empty-seat">
                            <Plus />
                          </span>
                        )}
                        <strong title={names[index]}>
                          {status === "playing" && names[index] && (
                            <b className="seat-score">{totals?.[index]}</b>
                          )}
                          {names[index] ?? (status === "waiting" ? t.open : t.reserved)}
                        </strong>
                      </div>
                    ))}
                    <div className="lobby-actions">
                      {open ? (
                        <button
                          type="button"
                          className="primary sit"
                          aria-label={t.sit(host)}
                          disabled={disabled || seated}
                          onClick={() => send({ type: "sit", tableId: id })}
                        >
                          {t.join}
                        </button>
                      ) : status === "playing" ? (
                        <>
                          <small>
                            {t.playing} · {sr.deal} {deal}/9
                          </small>
                          <button
                            type="button"
                            className="primary"
                            disabled={disabled}
                            onClick={() => {
                              voice.leave();
                              go("observe", id);
                            }}
                          >
                            <Eye />
                            {t.observe}
                          </button>
                        </>
                      ) : (
                        <small>{t.full}</small>
                      )}
                    </div>
                  </article>
                );
              })}
              {!seated && (
                <button
                  type="button"
                  className="open-table"
                  aria-label={t.newTable}
                  disabled={disabled}
                  onClick={create}
                >
                  <Trim />
                  {["left", "right", "bottom"].map((place) => (
                    <span key={place} className="seat-row">
                      <span className="empty-seat">
                        <Plus />
                      </span>
                    </span>
                  ))}
                  <span className="free-title">
                    <strong>{t.spare}</strong>
                    <b>0/3</b>
                  </span>
                </button>
              )}
            </section>
          </div>
        ) : (
          <div key={page} className="club-page">
            <h1>
              {page === "players"
                ? t.players
                : page === "stats"
                  ? sr.standings.title
                  : page === "history"
                    ? t.history
                    : t.account}
            </h1>
            {page === "players" ? (
              <Players online={online} self={player} />
            ) : page === "stats" ? (
              <Stats />
            ) : page === "history" ? (
              <Results />
            ) : (
              profile(() => go("history"))
            )}
          </div>
        )}
        {counting && connected && (
          <div className="launch" role="status">
            <b key={countDown}>{countDown}</b>
            <button
              type="button"
              disabled={disabled}
              onClick={() => send({ type: "ready", tableId: counting.id, ready: false })}
            >
              {t.stop}
            </button>
          </div>
        )}
        <nav className="club-tabs" aria-label={t.title}>
          <button type="button" aria-current={page === "home" ? "page" : undefined} onClick={back}>
            <Suit index={3} />
            {t.home}
          </button>
          <button
            type="button"
            aria-current={page === "players" ? "page" : undefined}
            onClick={() => go("players")}
          >
            <UsersRound />
            {t.players}
          </button>
          <button
            type="button"
            aria-current={page === "stats" ? "page" : undefined}
            onClick={() => go("stats")}
          >
            <Trophy />
            {sr.standings.title}
          </button>
          <History tab current={page === "history"} open={() => go("history")} />
          <button
            type="button"
            onClick={() => {
              voice.leave();
              go("practice");
            }}
          >
            <Bot />
            {t.practice}
          </button>
          <Chat player={player} socket={socket} connected={connected} />
        </nav>
      </div>
    </main>
  );
}
