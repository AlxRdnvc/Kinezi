import { useFinish } from "../table/useFinish.ts";
import { type Action, type Players, SEATS } from "@kinezi/engine";
import { useCallback, useEffect, useState } from "react";
import { ChartNoAxesColumn, ChevronDown, BookOpen, Users, Eye, ArrowRight } from "lucide-react";
import { en, localText } from "../i18n/en.ts";
import { Suit } from "../table/Card.tsx";
import { Felt } from "../table/Felt.tsx";
import { Hand } from "../table/Hand.tsx";
import { NewMatch } from "./NewMatch.tsx";
import { Dialog, Rules, Scores } from "../table/Dialogs.tsx";
import { saveOrder } from "../table/order.ts";
import { type Mode, act, computerMove, newGame, nextDeal, project } from "./game.ts";

function clearOrders(key: string) {
  for (const seat of SEATS) saveOrder(key + seat, null);
}

type Panel = "scores" | "rules" | "newMatch" | null;
export function LocalTable() {
  const [game, setGame] = useState(() => newGame());
  const [panel, setPanel] = useState<Panel>(null);
  const { match, mode, covered } = game;
  const view = project(game);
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
    if (view.turn === view.self)
      setGame((previous) => (previous === game ? act(game, view.self, action) : previous));
  }

  useEffect(() => {
    if (mode !== "practice" || panel || match.turn === null || match.turn === 0) return;
    const timer = window.setTimeout(
      () => setGame((old) => (old === game ? computerMove(old) : old)),
      1050,
    );
    return () => window.clearTimeout(timer);
  }, [game, mode, match.turn, panel]);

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
          <div className="brand">
            <Suit index={3} />
            {en.title}
          </div>
          <button
            type="button"
            aria-label={localText.newMatch}
            className="mode plain"
            onClick={() => setPanel("newMatch")}
          >
            <Users />
            {localText[mode]}
            <ChevronDown />
          </button>
        </div>
        <div className="progress">
          <div>
            {en.deal} <b>{view.deal}</b> <span>/ 9</span>
          </div>
          <div className="ticks" aria-hidden="true">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <i key={n} className={n <= view.deal ? "on" : ""} />
            ))}
          </div>
        </div>
        <div className="nav-buttons flex items-center">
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
      <Felt view={view} covered={covered} />
      {done ? (
        <section
          className="handoff"
          inert={!!held}
          style={held ? { visibility: "hidden" } : undefined}
        >
          <button type="button" onClick={() => setPanel("scores")}>
            {en.scoreboard}
          </button>
          <button type="button" className="primary" onClick={advance}>
            {match.phase === "finished" ? en.rematch : en.next}
            <ArrowRight />
          </button>
        </section>
      ) : covered ? (
        <section className="handoff" aria-live="polite">
          <h2>{en.give(match.players[view.self])}</h2>
          <p>{en.hidden}</p>
          <button
            type="button"
            className="primary"
            onClick={() => setGame({ ...game, covered: false })}
          >
            <Eye />
            {en.show}
          </button>
        </section>
      ) : (
        <Hand
          key={`${key}${view.self}:${view.hand.length}`}
          orderKey={key + view.self}
          view={view}
          submit={submit}
          hide={mode === "shared" ? () => setGame({ ...game, covered: true }) : undefined}
        />
      )}
      {panel && !held && (
        <Dialog
          close={() => setPanel(null)}
          title={
            panel === "rules"
              ? en.ruleTitle
              : panel === "scores"
                ? en.scoreboard
                : localText.newMatch
          }
        >
          {panel === "rules" ? (
            <Rules />
          ) : panel === "scores" ? (
            <Scores view={view} advance={advance} />
          ) : (
            <NewMatch mode={mode} players={match.players} start={restart} />
          )}
        </Dialog>
      )}
    </main>
  );
}
