import { SoundButton } from "../table/SoundButton.tsx";
import { useMoveFeedback } from "../table/effects.ts";
import { useStrongest } from "../table/useStrongest.ts";
import { useFinish } from "../table/useFinish.ts";
import { type Action, type Players, SEATS } from "@kinezi/engine";
import { useCallback, useEffect, useState } from "react";
import { ChartNoAxesColumn, ChevronDown, BookOpen, Users, Eye, ArrowRight } from "lucide-react";
import { sr, type localText } from "../i18n/sr.ts";
import { Suit } from "../table/Card.tsx";
import { Felt } from "../table/Felt.tsx";
import { Hand } from "../table/Hand.tsx";
import type { NewMatch } from "./NewMatch.tsx";
import { Dialog, Rules, Scores } from "../table/Dialogs.tsx";
import { saveOrder } from "../table/order.ts";
import { type Mode, act, computerMove, newGame, nextDeal, project } from "./game.ts";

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
  const held = useFinish(view, done, showScores);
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
        <div className="progress">
          <div>
            <strong className="deal-label">{sr.deal} </strong>
            <b>{view.deal}</b> <span>/ 9</span>
          </div>
          <div className="ticks" aria-hidden="true">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <i key={n} className={n <= view.deal ? "on" : ""} />
            ))}
          </div>
        </div>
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
          <button type="button" className="primary" onClick={advance}>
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
      {panel && !held && (
        <Dialog
          close={() => setPanel(null)}
          title={
            panel === "rules"
              ? sr.ruleTitle
              : panel === "scores"
                ? sr.scoreboard
                : (preview?.labels.newMatch ?? sr.lobby.practice)
          }
        >
          {panel === "rules" ? (
            <Rules />
          ) : panel === "scores" ? (
            <Scores view={view} advance={advance} />
          ) : (
            preview && <preview.Setup mode={mode} players={match.players} start={restart} />
          )}
        </Dialog>
      )}
    </main>
  );
}
