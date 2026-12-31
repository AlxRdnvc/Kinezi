import type { Action } from "@kinezi/engine";
import { ack, type Intent, observation, type State, state } from "@kinezi/protocol";
import { BookOpen, ChartNoAxesColumn, ChevronLeft, Wifi, WifiOff } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { Chat } from "../club/Chat.tsx";
import { sr } from "../i18n/sr.ts";
import { Backs, Suit } from "../table/Card.tsx";
import { Dialog, Rules, Scores } from "../table/Dialogs.tsx";
import { useMoveFeedback } from "../table/effects.ts";
import { Felt, Player } from "../table/Felt.tsx";
import { Hand } from "../table/Hand.tsx";
import { DealProgress } from "../table/Ornaments.tsx";
import { saveOrder } from "../table/order.ts";
import { SoundButton } from "../table/SoundButton.tsx";
import { useFinish } from "../table/useFinish.ts";
import { useStrongest } from "../table/useStrongest.ts";
import "../styles.css";
import "./network.css";

export function Network({
  player,
  tableId,
  back,
  voice,
  offer,
  observer = false,
  trialSocket,
}: {
  player?: string;
  voice?: ReactNode;
  offer?: ReactNode;
  observer?: boolean;
  trialSocket?: () => Socket;
  tableId?: string;
  back?: () => void;
}) {
  const [arrival, setArrival] = useState("");
  const [message, setMessage] = useState("");
  const [latest, setSnapshot] = useState<State>();
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState<Intent | null>(null);
  const [panel, setPanel] = useState<"rules" | "scores" | null>(null);
  const showScores = useCallback(() => setPanel("scores"), []);
  const finish = useFinish(
    latest,
    latest?.view.turn === null,
    latest?.view.phase === "finished",
    showScores,
  );
  const held = finish?.scoring ? null : finish;
  const reviewing = !!finish?.scoring;
  const visiblePanel = reviewing ? "scores" : panel;
  const snapshot = finish?.value ?? latest;
  const strongest = useStrongest(snapshot?.view);
  useMoveFeedback(
    snapshot?.view,
    snapshot?.version ?? 0,
    connected && !!snapshot?.control && !strongest && !pending,
  );
  const [composer, setComposer] = useState<HTMLDivElement | null>(null);
  const client = useRef<Socket | null>(null);
  const last = useRef<State | undefined>(undefined);
  const busy = useRef(false);

  useEffect(() => {
    const socket = trialSocket
      ? trialSocket()
      : tableId
        ? io({
            path: "/api/v1/socket.io",
            auth: { protocol: 1, tableId, ...(observer ? { observe: true } : {}) },
            transports: ["websocket"],
            forceNew: true,
          })
        : null;
    if (!socket) return;
    client.current = socket;
    socket.on("club:closed", () => back?.());
    let recovery = 0;
    const reconnect = () => {
      if (!navigator.onLine) return;
      socket.disconnect();
      socket.connect();
    };
    const refresh = () => {
      if (document.hidden || !navigator.onLine) return;
      if (!socket.connected) socket.connect();
      else if (!observer && tableId) socket.emit("table:sync", { tableId });
    };
    const offline = () => {
      setConnected(false);
      socket.disconnect();
    };
    socket.on("connect", () => {
      clearTimeout(recovery);
      recovery = window.setTimeout(reconnect, 10000);
    });
    socket.on("disconnect", () => {
      clearTimeout(recovery);
      setConnected(false);
    });
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    socket.on("connect_error", (error) => {
      if (error.message !== "DENIED") return;
      back?.();
    });
    let timer = 0;
    socket.on("table:watching", (name: unknown) => {
      if (typeof name !== "string") return;
      clearTimeout(timer);
      setArrival(name);
      timer = window.setTimeout(() => setArrival(""), 3000);
    });
    socket.on(observer ? "table:observe" : "table:state", (input: unknown) => {
      const publicState = observer ? observation.safeParse(input).data : null;
      if (observer && !publicState) return;
      const parsed = state.safeParse(
        publicState
          ? { ...publicState, control: false, view: { ...publicState.view, self: 0, hand: [] } }
          : input,
      );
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
      clearTimeout(recovery);
      last.current = next;
      setSnapshot(next);
      setConnected(true);
      if (next.view.turn === null && prev?.view.turn !== null) setPanel(null);
      if (prev && prev.view.deal !== next.view.deal) setPanel(null);
      if (prev && (prev.view.deal !== next.view.deal || next.view.turn === null))
        saveOrder(orderKey(prev), null);
    });
    return () => {
      clearTimeout(timer);
      clearTimeout(recovery);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
      socket.removeAllListeners();
      socket.disconnect();
      client.current = null;
    };
  }, [trialSocket, tableId, back, observer]);

  useEffect(() => {
    const socket = client.current;
    if (!pending || !connected || !socket) return;
    let stopped = false;
    let attempts = 0;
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
          if (socket.connected && ++attempts >= 2) {
            // Rejoin and retry the same idempotent action after the fresh snapshot.
            socket.disconnect();
            socket.connect();
          } else if (socket.connected) {
            socket.emit("table:sync", { tableId: pending.tableId });
            send();
          }
          return;
        }
        if (!result.data.ok) {
          setMessage(sr.retry);
          socket.emit("table:sync", { tableId: pending.tableId });
        }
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
          <p>{sr.connecting}</p>
          {back && (
            <button type="button" onClick={back}>
              <ChevronLeft />
              {sr.lobby.back}
            </button>
          )}
        </section>
      </main>
    );
  const { view, control, online, matchId, tableId: activeId, version } = snapshot;
  const locked = reviewing || strongest || !!held || !connected || !control || !!pending;
  function submit(move: Action | { type: "next" }) {
    if (locked || busy.current || !client.current?.connected) return;
    // Presence-only publications replace the object without invalidating the turn.
    if (
      last.current?.version !== version ||
      last.current.matchId !== matchId ||
      !last.current.control
    ) {
      client.current.emit("table:sync", { tableId: activeId });
      return;
    }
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
    ? sr.connecting
    : pending
      ? sr.pending
      : observer
        ? sr.lobby.observe
        : !control
          ? sr.readOnly
          : message || sr.online;
  return (
    <main className="game network" data-version={version} data-self={view.self}>
      <header>
        <div className="brand-group">
          {back ? (
            <button className="back" type="button" onClick={back}>
              <ChevronLeft />
              {sr.lobby.back}
            </button>
          ) : (
            <div className="brand">
              <Suit index={3} />
              {sr.title}
            </div>
          )}
          <span className="connection" role="status">
            {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
            {status}
          </span>
        </div>
        <DealProgress deal={view.deal} />
        <div className="nav-buttons flex items-center">
          {voice ?? <SoundButton />}
          <button
            type="button"
            disabled={!!held}
            aria-label={sr.scores}
            onClick={() => setPanel("scores")}
          >
            <ChartNoAxesColumn />
            <span>{sr.scores}</span>
          </button>
          {tableId && (
            <Chat player={player} composer={composer} socket={client} connected={connected} table />
          )}
          {!tableId && (
            <button
              type="button"
              disabled={!!held}
              aria-label={sr.rules}
              onClick={() => setPanel("rules")}
            >
              <BookOpen />
              <span>{sr.rules}</span>
            </button>
          )}
        </div>
      </header>
      <Felt
        strongest={strongest}
        view={view}
        covered={observer}
        online={connected ? online : [false, false, false]}
        arrival={arrival}
        notice={!connected || pending || (!observer && (!control || message)) ? status : ""}
      />
      {observer ? (
        <section className="watch-seat">
          <div className="opponent">
            <Player view={view} seat={0} watching offline={!connected || !online[0]} />
            <Backs count={view.counts[0]} />
          </div>
          <div className="watch-results">
            {view.players.map((name, i) => (
              <div key={name}>
                <span>{name}</span>
                <b>{view.totals[i]}</b>
              </div>
            ))}
          </div>
        </section>
      ) : view.turn === null ? (
        <section
          className="handoff"
          inert={!!held}
          style={held ? { visibility: "hidden" } : undefined}
        >
          {connected && !control && (
            <button
              type="button"
              className="take"
              onClick={() =>
                client.current?.emit("table:control", { tableId: activeId, takeOver: true })
              }
            >
              {sr.takeover}
            </button>
          )}
          <button type="button" onClick={() => setPanel("scores")}>
            {sr.scoreboard}
          </button>
          {view.phase === "finished" && !finish && !visiblePanel && offer}
          {next && (
            <button type="button" className="primary" disabled={locked} onClick={next}>
              {sr.next}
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
          offline={!connected}
          takeover={
            connected && !control
              ? () => client.current?.emit("table:control", { tableId: activeId, takeOver: true })
              : undefined
          }
        />
      )}
      {tableId && <div className="quick-chat" ref={setComposer} />}
      {visiblePanel && !held && (
        <Dialog
          fixed={reviewing}
          title={visiblePanel === "scores" ? sr.scoreboard : sr.ruleTitle}
          close={() => setPanel(null)}
        >
          {visiblePanel === "rules" ? (
            <Rules />
          ) : (
            <Scores view={view} locked={locked} advance={observer ? undefined : next} />
          )}
          {!reviewing && tableId && visiblePanel === "scores" && (
            <button className="rules-link" type="button" onClick={() => setPanel("rules")}>
              <BookOpen />
              {sr.rules}
            </button>
          )}
          {back && visiblePanel === "scores" && view.phase === "finished" && (
            <>
              {offer}
              <button type="button" className="primary w-full" onClick={back}>
                {sr.lobby.back}
              </button>
            </>
          )}
        </Dialog>
      )}
    </main>
  );
}
function orderKey(s: State) {
  return `kinezi:order:${s.matchId}:${s.view.deal}:${s.view.self}`;
}
