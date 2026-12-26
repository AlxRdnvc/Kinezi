import { useFinish } from "../table/useFinish.ts";
import { Chat } from "../club/Chat.tsx";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { io, type Socket } from "socket.io-client";
import { ack, state, type State, type Intent } from "@kinezi/protocol";
import type { Action } from "@kinezi/engine";
import { ChartNoAxesColumn, BookOpen, Wifi, WifiOff } from "lucide-react";
import { en } from "../i18n/en.ts";
import { Suit } from "../table/Card.tsx";
import { Felt } from "../table/Felt.tsx";
import { Hand } from "../table/Hand.tsx";
import { Dialog, Scores, Rules } from "../table/Dialogs.tsx";
import { saveOrder } from "../table/order.ts";
import "../styles.css";
import "./network.css";

export function Network({
  tableId,
  back,
  voice,
  trialSocket,
}: {
  voice?: ReactNode;
  trialSocket?: () => Socket;
  tableId?: string;
  back?: () => void;
}) {
  const [message, setMessage] = useState("");
  const [latest, setSnapshot] = useState<State>();
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState<Intent | null>(null);
  const [panel, setPanel] = useState<"rules" | "scores" | null>(null);
  const showScores = useCallback(() => setPanel("scores"), []);
  const held = useFinish(latest, latest?.view.turn === null, showScores);
  const snapshot = held?.value ?? latest;
  const client = useRef<Socket | null>(null);
  const last = useRef<State | undefined>(undefined);
  const busy = useRef(false);

  useEffect(() => {
    const socket = trialSocket
      ? trialSocket()
      : tableId
        ? io({
            path: "/api/v1/socket.io",
            auth: { protocol: 1, tableId },
            transports: ["websocket"],
            forceNew: true,
          })
        : null;
    if (!socket) return;
    client.current = socket;
    socket.on("club:closed", () => back?.());
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (error) => {
      if (error.message !== "DENIED") return;
      back?.();
    });
    socket.on("table:state", (input: unknown) => {
      const parsed = state.safeParse(input);
      if (!parsed.success) return;
      const next = parsed.data;
      const prev = last.current;
      if (
        prev &&
        (prev.matchId !== next.matchId ||
          prev.tableId !== next.tableId ||
          prev.version > next.version)
      )
        return;
      last.current = next;
      setSnapshot(next);
      setConnected(true);
      if (next.view.turn === null && prev?.view.turn !== null) setPanel(null);
      if (prev && prev.view.deal !== next.view.deal) setPanel(null);
      if (prev && (prev.view.deal !== next.view.deal || next.view.turn === null))
        saveOrder(orderKey(prev), null);
    });
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      client.current = null;
    };
  }, [trialSocket, tableId, back]);

  useEffect(() => {
    const socket = client.current;
    if (!pending || !connected || !socket) return;
    let stopped = false;
    function send() {
      if (stopped || !socket?.connected) return;
      socket.timeout(2500).emit("game:act", pending, (err: unknown, data: unknown) => {
        if (stopped || !pending) return;
        const result = ack.safeParse(data);
        if (
          err ||
          !result.success ||
          (result.data.ok &&
            (result.data.data.actionId !== pending.actionId ||
              result.data.data.matchId !== pending.matchId))
        ) {
          if (socket.connected) {
            socket.emit("table:sync", { tableId: pending.tableId });
            send();
          }
          return;
        }
        if (!result.data.ok) setMessage(en.retry);
        busy.current = false;
        setPending(null);
      });
    }
    send();
    return () => {
      stopped = true;
    };
  }, [pending, connected]);

  if (!snapshot)
    return (
      <main className="welcome">
        <section>
          <p>{en.connecting}</p>
          {back && (
            <button type="button" onClick={back}>
              {en.lobby.back}
            </button>
          )}
        </section>
      </main>
    );
  const { view, control, online, matchId, tableId: activeId, version } = snapshot;
  const locked = !!held || !connected || !control || !!pending;
  function submit(move: Action | { type: "next" }) {
    if (locked || busy.current || !client.current?.connected || snapshot !== last.current) return;
    busy.current = true;
    setMessage("");
    const base = {
      expectedVersion: version,
      matchId,
      tableId: activeId,
      dealId: view.deal,
      actionId: crypto.randomUUID(),
    };
    setPending(
      move.type === "play"
        ? { ...base, type: "play", cardIds: [...move.cardIds] }
        : { ...base, type: move.type },
    );
  }
  const next = view.phase === "betweenDeals" ? () => submit({ type: "next" }) : undefined;
  const status = !connected
    ? en.connecting
    : pending
      ? en.pending
      : !control
        ? en.readOnly
        : message || en.online;
  return (
    <main className="game network" data-version={version} data-self={view.self}>
      <header>
        <div className="brand-group">
          {back ? (
            <button className="plain back" type="button" onClick={back}>
              {en.lobby.back}
            </button>
          ) : (
            <div className="brand">
              <Suit index={3} />
              {en.title}
            </div>
          )}
          <span className="connection" role="status">
            {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
            {status}
          </span>
        </div>
        <div className="progress">
          {en.deal} <b>{view.deal}</b> <span>/ 9</span>
        </div>
        <div className="nav-buttons flex items-center">
          {connected && !control && (
            <button
              type="button"
              className="take"
              onClick={() =>
                client.current?.emit("table:control", { tableId: activeId, takeOver: true })
              }
            >
              {en.takeover}
            </button>
          )}
          {voice}
          {tableId && <Chat socket={client} connected={connected} table />}
          <button
            type="button"
            disabled={!!held}
            aria-label={en.scores}
            onClick={() => setPanel("scores")}
          >
            <ChartNoAxesColumn />
            <span>{en.scores}</span>
          </button>
          <button
            type="button"
            disabled={!!held}
            aria-label={en.rules}
            onClick={() => setPanel("rules")}
          >
            <BookOpen />
            <span>{en.rules}</span>
          </button>
        </div>
      </header>
      <Felt view={view} covered={false} online={online} />
      {view.turn === null ? (
        <section
          className="handoff"
          inert={!!held}
          style={held ? { visibility: "hidden" } : undefined}
        >
          <button type="button" onClick={() => setPanel("scores")}>
            {en.scoreboard}
          </button>
          {next && (
            <button type="button" className="primary" disabled={locked} onClick={next}>
              {en.next}
            </button>
          )}
        </section>
      ) : (
        <Hand
          key={`${orderKey(snapshot)}:${view.hand.length}`}
          view={view}
          orderKey={orderKey(snapshot)}
          submit={submit}
          locked={locked}
        />
      )}
      {panel && !held && (
        <Dialog
          title={panel === "scores" ? en.scoreboard : en.ruleTitle}
          close={() => setPanel(null)}
        >
          {panel === "rules" ? <Rules /> : <Scores view={view} locked={locked} advance={next} />}
          {back && panel === "scores" && view.phase === "finished" && (
            <button type="button" className="primary w-full" onClick={back}>
              {en.lobby.returnForRematch}
            </button>
          )}
        </Dialog>
      )}
    </main>
  );
}
function orderKey(s: State) {
  return `kinezi:order:${s.matchId}:${s.view.deal}:${s.view.self}`;
}
