import { useEffect, useRef, useState } from "react";

import { io, type Socket } from "socket.io-client";
import { auth, ack, state, type State, type Intent } from "@kinezi/protocol";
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

const key = "kinezi:trial";
function stored() {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
export function Network({ tableId, back }: { tableId?: string; back?: () => void }) {
  const [token, setToken] = useState(() => (tableId ? null : stored()));
  const [message, setMessage] = useState("");
  const [joining, setJoining] = useState(false);
  const [snapshot, setSnapshot] = useState<State>();
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState<Intent | null>(null);
  const [panel, setPanel] = useState<"rules" | "scores" | null>(null);
  const client = useRef<Socket | null>(null);
  const last = useRef<State | undefined>(undefined);
  const busy = useRef(false);

  async function join() {
    setJoining(true);
    try {
      sessionStorage.setItem(key, "");
      sessionStorage.removeItem(key);
    } catch {
      setMessage(en.storageNeeded);
      setJoining(false);
      return;
    }
    try {
      const response = await fetch("/dev/join", { method: "POST" });
      if (!response.ok) {
        setMessage(en.noSeat);
        return;
      }
      const data = auth.parse(await response.json());
      sessionStorage.setItem(key, data.token);
      setMessage("");
      setToken(data.token);
    } catch {
      setMessage(en.noSeat);
    } finally {
      setJoining(false);
    }
  }

  useEffect(() => {
    if (!token && !tableId) return;
    const socket = tableId
      ? io({
          path: "/api/v1/socket.io",
          auth: { protocol: 1, tableId },
          transports: ["websocket"],
          forceNew: true,
        })
      : io({ auth: { protocol: 1, token }, transports: ["websocket"] });
    client.current = socket;
    socket.on("club:closed", () => back?.());
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (error) => {
      if (error.message !== "DENIED") return;
      if (tableId) {
        back?.();
        return;
      }
      sessionStorage.removeItem(key);
      setMessage(en.expired);
      setToken(null);
      setPending(null);
      busy.current = false;
      last.current = undefined;
      setSnapshot(undefined);
      setPanel(null);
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
      if (next.view.turn === null && prev?.view.turn !== null) setPanel("scores");
      if (prev && prev.view.deal !== next.view.deal) setPanel(null);
      if (prev && (prev.view.deal !== next.view.deal || next.view.turn === null))
        saveOrder(orderKey(prev), null);
    });
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      client.current = null;
    };
  }, [token, tableId, back]);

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

  if (tableId && !snapshot)
    return (
      <main className="welcome">
        <section>
          <p>{en.connecting}</p>
          <button type="button" onClick={back}>
            {en.lobby.back}
          </button>
        </section>
      </main>
    );
  if (!snapshot || (!token && !tableId))
    return (
      <main className="welcome">
        <section>
          <div className="brand">
            <Suit index={3} />
            {en.title}
          </div>
          <h1>{en.localTrial}</h1>
          <p>{en.trialHelp}</p>
          <button type="button" className="primary" onClick={join} disabled={!!token || joining}>
            {token || joining ? en.joining : en.join}
          </button>
          <p role="status">{message}</p>
        </section>
      </main>
    );

  const { view, control, online, matchId, tableId: activeId, version } = snapshot;
  const locked = !connected || !control || !!pending;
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
          <button type="button" aria-label={en.scores} onClick={() => setPanel("scores")}>
            <ChartNoAxesColumn />
            <span>{en.scores}</span>
          </button>
          <button type="button" aria-label={en.rules} onClick={() => setPanel("rules")}>
            <BookOpen />
            <span>{en.rules}</span>
          </button>
        </div>
      </header>
      <Felt view={view} covered={false} online={online} />
      {view.turn === null ? (
        <section className="handoff">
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
      {panel && (
        <Dialog
          title={panel === "scores" ? en.scoreboard : en.ruleTitle}
          close={() => setPanel(null)}
        >
          {panel === "rules" ? <Rules /> : <Scores view={view} locked={locked} advance={next} />}
        </Dialog>
      )}
    </main>
  );
}
function orderKey(s: State) {
  return `kinezi:order:${s.matchId}:${s.view.deal}:${s.view.self}`;
}
