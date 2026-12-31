import { type Action, type Players, SEATS } from "@kinezi/engine";
import {
  ArrowRight,
  BookOpen,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronLeft,
  Eye,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { type localText, sr } from "../i18n/sr.ts";
import { Suit } from "../table/Card.tsx";
import { Dialog, Rules, Scores } from "../table/Dialogs.tsx";
import { useMoveFeedback } from "../table/effects.ts";
import { Felt } from "../table/Felt.tsx";
import { Hand } from "../table/Hand.tsx";
import { DealProgress } from "../table/Ornaments.tsx";
import { saveOrder } from "../table/order.ts";
import { SoundButton } from "../table/SoundButton.tsx";
import { useFinish } from "../table/useFinish.ts";
import { useStrongest } from "../table/useStrongest.ts";
import { act, computerMove, type Mode, newGame, nextDeal, project } from "./game.ts";
import type { NewMatch } from "./NewMatch.tsx";

function clearOrders(key: string) {
  for (const seat of SEATS) saveOrder(key + seat, null);
}

type Panel = "scores" | "rules" | "newMatch" | null;
type TableProps =
  | { preview: { Setup: typeof NewMatch; labels: typeof localText } }
  | { name: string; photo?: string | null | undefined; back: () => void };
export function LocalTable(props: TableProps) {
  const preview = "preview" in props ? props.preview : null;
  const [game, setGame] = useState(() => {
    if ("preview" in props) return newGame();
    const bots = sr.lobby.bots.filter((name) => name.toLowerCase() !== props.name.toLowerCase());
    if (!bots[0] || !bots[1]) throw Error("Missing practice players");
    return newGame("practice", [props.name, bots[0], bots[1]]);
  });
  const [panel, setPanel] = useState<Panel>(null);
  const { match, mode, covered } = game;
  const view = {
    ...project(game),
    photos: "photo" in props ? [props.photo ?? null, null, null] : undefined,
  };
  const strongest = useStrongest(view);
  useMoveFeedback(view, match.actions.length, !strongest && !covered && !panel);
  const done = match.turn === null;
  const showScores = useCallback(() => setPanel("scores"), []);
  const finish = useFinish(view, done, match.phase === "finished", showScores);
  const held = finish?.scoring ? null : finish;
  const reviewing = !!finish?.scoring;
  const visiblePanel = reviewing ? "scores" : panel;
  const key = `kinezi:order:${game.id}:${match.deal}:`;
  function restart(nextMode: Mode, names: Players) {
    clearOrders(key);
    setPanel(null);
    setGame(newGame(nextMode, names));
  }
  function advance() {
    if (match.phase === "finished") restart(mode, match.players);
    else if (match.phase === "betweenDeals") {
      setPanel(null);
      setGame(nextDeal(game));
    }
  }
  function submit(action: Action) {
    if (!strongest && view.turn === view.self)
      setGame((previous) => (previous === game ? act(game, view.self, action) : previous));
  }

  useEffect(() => {
    if (strongest || mode !== "practice" || panel || match.turn === null || match.turn === 0)
      return;
    const timer = window.setTimeout(
      () => setGame((old) => (old === game ? computerMove(old) : old)),
      1050,
    );
    return () => window.clearTimeout(timer);
  }, [game, mode, match.turn, panel, strongest]);

  useEffect(() => {
    if (!done) return;
    clearOrders(key);
    setPanel(null);
  }, [done, key]);

  useEffect(() => {
    // A discarded local game has no server snapshot to return to.
    const leaving = (event: PageTransitionEvent) => {
      if (!event.persisted) clearOrders(key);
    };
    window.addEventListener("pagehide", leaving);
    return () => window.removeEventListener("pagehide", leaving);
  }, [key]);

  useEffect(() => {
    if (mode !== "shared") return;
    const conceal = () => {
      if (document.hidden)
        setGame((old) => (old.match.turn === null ? old : { ...old, covered: true }));
    };
    document.addEventListener("visibilitychange", conceal);
    return () => document.removeEventListener("visibilitychange", conceal);
  }, [mode]);

  return (
    <main className="game">
      <header>
        <div className="brand-group">
          {"back" in props ? (
            <button
              type="button"
              className="back"
              onClick={() => {
                clearOrders(key);
                props.back();
              }}
            >
              <ChevronLeft />
              {sr.lobby.back}
            </button>
          ) : (
            <>
              <div className="brand">
                <Suit index={3} />
                {sr.title}
              </div>
              <button
                type="button"
                aria-label={props.preview.labels.newMatch}
                className="mode plain"
                onClick={() => setPanel("newMatch")}
              >
                <Users />
                {props.preview.labels[mode]}
                <ChevronDown />
              </button>
            </>
          )}
        </div>
        <DealProgress deal={view.deal} />
        <div className="nav-buttons flex items-center">
          <SoundButton />
          <button
            type="button"
            disabled={!!held}
            aria-label={sr.scores}
            onClick={() => setPanel("scores")}
          >
            <ChartNoAxesColumn />
            <span>{sr.scores}</span>
          </button>
          <button
            type="button"
            disabled={!!held}
            aria-label={sr.rules}
            onClick={() => setPanel("rules")}
          >
            <BookOpen />
            <span>{sr.rules}</span>
          </button>
        </div>
      </header>
      <Felt strongest={strongest} view={view} covered={covered} />
      {done ? (
        <section
          className="handoff"
          inert={!!held}
          style={held ? { visibility: "hidden" } : undefined}
        >
          <button type="button" onClick={() => setPanel("scores")}>
            {sr.scoreboard}
          </button>
          <button type="button" className="primary" disabled={reviewing} onClick={advance}>
            {match.phase === "finished" ? sr.rematch : sr.next}
            <ArrowRight />
          </button>
        </section>
      ) : covered ? (
        <section className="handoff" aria-live="polite">
          <h2>{sr.give(match.players[view.self])}</h2>
          <p>{sr.hidden}</p>
          <button
            type="button"
            className="primary"
            onClick={() => setGame({ ...game, covered: false })}
          >
            <Eye />
            {sr.show}
          </button>
        </section>
      ) : (
        <Hand
          key={`${key}${view.self}:${view.hand.length}`}
          orderKey={key + view.self}
          view={view}
          locked={strongest}
          submit={submit}
          hide={mode === "shared" ? () => setGame({ ...game, covered: true }) : undefined}
        />
      )}
      {visiblePanel && !held && (
        <Dialog
          fixed={reviewing}
          close={() => setPanel(null)}
          title={
            visiblePanel === "rules"
              ? sr.ruleTitle
              : visiblePanel === "scores"
                ? sr.scoreboard
                : (preview?.labels.newMatch ?? sr.lobby.practice)
          }
        >
          {visiblePanel === "rules" ? (
            <Rules />
          ) : visiblePanel === "scores" ? (
            <Scores view={view} locked={reviewing} advance={advance} />
          ) : (
            preview && <preview.Setup mode={mode} players={match.players} start={restart} />
          )}
        </Dialog>
      )}
    </main>
  );
}
