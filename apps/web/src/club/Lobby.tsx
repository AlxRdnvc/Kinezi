import {
  type Command,
  type Directory,
  directory,
  type LobbyView,
  lobby,
} from "@kinezi/protocol/lobby";
import { ArrowRight, Bot, Check, Plus, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { sr } from "../i18n/sr.ts";
import { Network } from "../network/Network.tsx";
import { Suit } from "../table/Card.tsx";
import { Chat } from "./Chat.tsx";
import { refreshIfChanged } from "./fresh.ts";
import { History } from "./History.tsx";

import { Leaderboard } from "./Standings.tsx";
import { useVoice } from "./Voice.tsx";
import "./lobby.css";

const t = sr.lobby;
export function Lobby({
  player,
  practice,
  showAccount,
  expired,
}: {
  player: string;
  practice: () => void;
  showAccount: () => void;
  expired: () => void;
}) {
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
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState("");
  const [game, setGame] = useState<string | null>(() =>
    new URLSearchParams(location.search).get("play"),
  );
  useEffect(() => {
    if (!game) refreshIfChanged();
  }, [game]);
  const createRequest = useRef(crypto.randomUUID());

  const socket = useRef<Socket | null>(null);
  const back = useCallback(() => {
    history.replaceState(null, "", "/");
    setGame(null);
  }, []);
  useEffect(() => {
    const client = io({
      path: "/api/v1/socket.io",
      auth: { protocol: 1 },
      transports: ["websocket"],
      forceNew: true,
    });
    socket.current = client;
    client.on("club:lobby", (raw: unknown) => {
      const result = lobby.safeParse(raw);
      if (!result.success) return;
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
  }, [expired]);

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
  if (game) return <Network player={player} tableId={game} back={back} voice={voice.button} />;
  const online = new Set(data?.online.map((p) => p.id));
  const others = listings.filter((row) => !data?.tables.some((table) => table.id === row.id));
  const disabled = !connected || busy;
  return (
    <main className="lobby">
      <div className="lobby-frame">
        <div className="lobby-nav">
          <div className="brand">
            <Suit index={3} />
            {sr.title}
          </div>
          {voice.button}
          <Chat player={player} socket={socket} connected={connected} />
          <button
            type="button"
            onClick={() => {
              voice.leave();
              showAccount();
            }}
          >
            <UserRound />
            {t.account}
          </button>
        </div>
        {upgrade && (
          <button type="button" className="primary" onClick={() => location.reload()}>
            {t.update}
          </button>
        )}
        <div className="lobby-heading">
          <div>
            <small>{connected ? t.online : sr.connecting}</small>
            <h1>{t.title}</h1>
          </div>
          <button
            type="button"
            className="primary"
            onClick={() => {
              voice.leave();
              practice();
            }}
          >
            <Bot />
            {t.practice}
          </button>
        </div>
        <div className="lobby-grid">
          <aside>
            <History />
            <Leaderboard />
            <h2>
              {t.here} · {data?.online.length ?? 0}
            </h2>
            {data?.online.map((p) => (
              <div className="friend" key={p.id}>
                <i />
                {p.name}
                {p.id === player && <small>{sr.you}</small>}
              </div>
            ))}
          </aside>
          <section>
            <h2>{t.myTables}</h2>
            {notice && <p role="status">{notice}</p>}
            {error && <p role="alert">{error}</p>}
            {data?.tables.map((table) => {
              const own = table.host === player;
              const self = table.seats.find((s) => s.id === player);
              const host = table.seats.find((s) => s.id === table.host);
              const missing = table.seats.filter((s) => !online.has(s.id));
              const absent = missing.length === 1 ? missing[0] : undefined;
              const allReady = table.seats.length === 3 && table.seats.every((s) => s.ready);
              const id = table.id;

              const target = table.seats.find(
                (seat) => confirm === `${id}:${table.revision}:${seat.id}`,
              );
              const voted = table.votes.includes(player);
              return (
                <article key={id}>
                  <h3>
                    {t.titleFor(host?.name ?? "")}
                    <small>{table.seats.length}/3</small>
                  </h3>
                  {[0, 1, 2].map((index) => {
                    const seat = table.seats.find((s) => s.seat === index);
                    return (
                      <div className="seat-row" key={index}>
                        <Suit index={index + 1} />
                        <strong>{seat?.name ?? t.open}</strong>
                        {seat && (
                          <span>
                            {!online.has(seat.id)
                              ? t.offline
                              : table.status === "playing"
                                ? t.online
                                : seat.ready
                                  ? t.ready
                                  : t.waiting}
                          </span>
                        )}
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
                    <div className="lobby-actions">
                      <span>{t.rematchCount(table.seats.filter((s) => s.ready).length)}</span>
                      <button
                        type="button"
                        className={self?.ready ? "plain" : "primary"}
                        disabled={disabled}
                        onClick={() =>
                          table.matchId &&
                          send({
                            type: "rematch",
                            tableId: id,
                            matchId: table.matchId,
                            revision: table.revision,
                            ready: !self?.ready,
                          })
                        }
                      >
                        {self?.ready ? t.withdraw : t.rematch}
                      </button>
                    </div>
                  ) : table.status === "waiting" ? (
                    <>
                      <div className="lobby-actions">
                        <button
                          type="button"
                          className="plain"
                          disabled={disabled}
                          onClick={() => setConfirm(id)}
                        >
                          {own ? t.close : t.leave}
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => send({ type: "ready", tableId: id, ready: !self?.ready })}
                        >
                          {self?.ready ? t.undo : t.ready}
                        </button>
                        {own && (
                          <button
                            type="button"
                            className="primary"
                            disabled={!allReady || disabled}
                            onClick={() =>
                              send({
                                type: "start",
                                tableId: id,
                                revision: table.revision,
                                requestId: crypto.randomUUID(),
                              })
                            }
                          >
                            {t.start}
                          </button>
                        )}
                      </div>
                      {confirm === id && (
                        <div className="lobby-actions">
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
                      <button
                        type="button"
                        className="primary"
                        disabled={disabled}
                        onClick={() => {
                          history.replaceState(null, "", `/?play=${id}`);
                          setGame(id);
                        }}
                      >
                        {t.play}
                        <ArrowRight />
                      </button>
                      {absent && absent.id !== player && table.matchId && (
                        <div className="abandon">
                          {!!table.votes.length && <p>{t.voted}</p>}
                          {confirm === id && <p>{t.notice(absent.name)}</p>}
                          {confirm !== id && !voted ? (
                            <button type="button" className="plain" onClick={() => setConfirm(id)}>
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
            {others.map(({ id, names, status }) => {
              const host = names[0] ?? "";
              const open = status === "waiting" && names.length < 3;
              return (
                <article key={id} className="directory-table">
                  <h3>
                    {t.titleFor(host)}
                    <small>{names.length}/3</small>
                  </h3>
                  {[0, 1, 2].map((index) => (
                    <div key={index} className="seat-row">
                      <Suit index={index + 1} />
                      <strong>{names[index] ?? t.open}</strong>
                    </div>
                  ))}
                  <div className="lobby-actions">
                    {open ? (
                      <button
                        type="button"
                        className="primary sit"
                        aria-label={t.sit(host)}
                        disabled={disabled}
                        onClick={() => send({ type: "sit", tableId: id })}
                      >
                        {t.join}
                        <ArrowRight />
                      </button>
                    ) : (
                      <small>{status === "playing" ? t.playing : t.full}</small>
                    )}
                  </div>
                </article>
              );
            })}
            <button
              type="button"
              className="open-table"
              disabled={disabled}
              onClick={() => send({ type: "create", requestId: createRequest.current })}
            >
              <Plus />
              <span>
                <strong>{t.spare}</strong>
                <small>{t.hostHint}</small>
              </span>
              <b>0/3</b>
            </button>
          </section>
        </div>
      </div>
    </main>
  );
}
