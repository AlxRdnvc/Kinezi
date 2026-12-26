import { type ReactNode, useEffect, useRef } from "react";
import { X, ArrowRight } from "lucide-react";
import { SEATS } from "@kinezi/engine";
import { en } from "../i18n/en.ts";
import type { PlayerView } from "./view.ts";

export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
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
        close();
      }}
      aria-labelledby="dialog-heading"
    >
      <div className="modal-head flex items-center justify-between">
        <h2 id="dialog-heading">{title}</h2>
        <button type="button" className="icon-button" aria-label={en.close} onClick={close}>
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
      {en.rulesText.map(([title, text]) => (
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
            ? `${en.draw} · ${winning.map((seat) => view.players[seat]).join(en.and)}`
            : en.winner(view.players[winning[0] as number] as string)}
        </h3>
      ) : view.phase === "betweenDeals" && winner !== undefined ? (
        <h3 className="result">{en.won(view.players[winner] as string)}</h3>
      ) : null}
      <table className="scores">
        <thead>
          <tr>
            <th>{en.deal}</th>
            {view.players.map((name) => (
              <th key={name} title={name}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        {[0, 1, 2].map((round) => {
          const first = round * 3;
          const subtotal = SEATS.map((seat) =>
            rows.slice(first, first + 3).reduce((sum, row) => sum + (row.points[seat] ?? 0), 0),
          );
          return (
            <tbody key={round}>
              {SEATS.map((i) => {
                const n = first + i + 1;
                return (
                  <tr key={i} aria-current={n === view.deal ? "step" : undefined}>
                    <th>{n}</th>
                    {SEATS.map((seat) => (
                      <td className={rows[n - 1]?.points[seat] === 0 ? "zero" : ""} key={seat}>
                        {rows[n - 1]?.points[seat] ?? "—"}
                      </td>
                    ))}
                  </tr>
                );
              })}
              <tr className="subtotal">
                <th>
                  {en.round} {round + 1}
                </th>
                {SEATS.map((i) => (
                  <td key={i}>{rows.length > first ? subtotal[i] : "—"}</td>
                ))}
              </tr>
              {round < 2 && rows.length >= first + 3 && (
                <tr className="running">
                  <th>{en.running}</th>
                  {SEATS.map((seat) => (
                    <td key={seat}>
                      {rows
                        .slice(0, first + 3)
                        .reduce((sum, row) => sum + (row.points[seat] ?? 0), 0)}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          );
        })}
        <tfoot>
          <tr>
            <th>{en.total}</th>
            {view.totals.map((points, i) => (
              <td key={view.players[i]}>{points}</td>
            ))}
          </tr>
        </tfoot>
      </table>
      <p className="note">{en.lowest}</p>
      {view.turn === null && advance && (
        <button type="button" className="primary w-full" disabled={locked} onClick={advance}>
          {end ? en.rematch : en.next}
          <ArrowRight />
        </button>
      )}
    </>
  );
}
