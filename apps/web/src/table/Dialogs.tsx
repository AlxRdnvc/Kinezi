import { type ReactNode, useEffect, useRef } from "react";
import { X, ArrowRight } from "lucide-react";
import { SEATS } from "@kinezi/engine";
import { sr } from "../i18n/sr.ts";
import type { PlayerView } from "./view.ts";

export function Dialog({
  title,
  close,
  children,
  fixed = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  fixed?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!fixed) close();
      }}
      aria-labelledby="dialog-heading"
    >
      <div className="modal-head flex items-center justify-between">
        <h2 id="dialog-heading">{title}</h2>
        <button
          disabled={fixed}
          type="button"
          className="icon-button"
          aria-label={sr.close}
          onClick={close}
        >
          <X />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

export function Rules() {
  return (
    <div className="rules">
      {sr.rulesText.map(([title, text]) => (
        <section key={title}>
          <h3>{title}</h3>
          <p>{text}</p>
        </section>
      ))}
    </div>
  );
}

export function Scores({
  view,
  advance,
  locked = false,
}: {
  view: Pick<
    PlayerView,
    "phase" | "turn" | "top" | "players" | "scores" | "lowest" | "totals" | "deal"
  >;
  advance?: (() => void) | undefined;
  locked?: boolean;
}) {
  const rows = view.scores;
  const end = view.phase === "finished";
  const winner = view.top?.seat;
  const winning = view.lowest;
  return (
    <>
      {end && winning ? (
        <h3 className="result">
          {winning.length > 1
            ? `${sr.draw} · ${winning.map((seat) => view.players[seat]).join(sr.and)}`
            : sr.winner(view.players[winning[0] as number] as string)}
        </h3>
      ) : view.phase === "betweenDeals" && winner !== undefined ? (
        <h3 className="result">{sr.won(view.players[winner] as string)}</h3>
      ) : null}
      <table className="scores">
        <thead>
          <tr>
            <th>{sr.deal}</th>
            {view.players.map((name) => (
              <th key={name} title={name}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.deal} className={row.deal % 3 === 0 ? "score-break" : ""}>
              <th scope="row">{row.deal}</th>
              {SEATS.map((seat) => {
                const won = row.points[seat] === 0;
                const sum = rows
                  .slice(0, index + 1)
                  .reduce((total, r) => total + (r.points[seat] ?? 0), 0);
                return (
                  <td key={seat}>
                    {won ? (
                      <span
                        className="win-star"
                        role="img"
                        aria-label={sr.dealWin}
                        title={sr.dealWin}
                      >
                        ★
                      </span>
                    ) : (
                      sum
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {rows.length === 9 && (
          <tfoot>
            <tr>
              <th>{sr.total}</th>
              {view.totals.map((points, i) => (
                <td key={view.players[i]}>{points}</td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      <p className="note">{rows.length ? sr.lowest : sr.noDeals}</p>
      {view.turn === null && advance && (
        <button type="button" className="primary w-full" disabled={locked} onClick={advance}>
          {end ? sr.rematch : sr.next}
          <ArrowRight />
        </button>
      )}
    </>
  );
}
