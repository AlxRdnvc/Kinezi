import { type Seat, nextSeat } from "@kinezi/engine";
import { Layers } from "lucide-react";
import { sr } from "../i18n/sr.ts";
import type { PlayerView } from "./view.ts";
import { Portrait } from "./Portrait.tsx";
import { Backs, Card, Suit } from "./Card.tsx";

export function Player({
  view,
  seat,
  watching = false,
  offline,
}: {
  view: PlayerView;
  seat: Seat;
  watching?: boolean;
  offline?: boolean;
}) {
  const self = !watching && seat === view.self;
  const active = seat === view.turn;
  const name = view.players[seat];
  return (
    <div
      className={`player ${active ? "active" : ""} ${self ? "self" : ""}`}
      data-seat={seat}
      aria-current={active ? "true" : undefined}
    >
      <div className="avatar">
        <Portrait seat={seat} />
        {view.photos?.[seat] && (
          <img
            className="portrait photo"
            alt=""
            src={`/api/v1/photo/${view.photos[seat]}`}
            onError={(e) => {
              e.currentTarget.hidden = true;
            }}
            key={view.photos[seat]}
          />
        )}
        {seat === view.dealer && (
          <span className="dealer" role="img" title={sr.dealer} aria-label={sr.dealer}>
            {sr.dealerMark}
          </span>
        )}
      </div>
      <div className="player-info">
        <div className="name">
          <strong title={name}>{name}</strong>
          {self && <span>{sr.you}</span>}
          {offline && <span className="offline">{sr.offline}</span>}
        </div>
        <div className="player-details">
          <Layers size={14} />
          {sr.cards(view.counts[seat])}
          {seat === view.passed && <span className="pass-label">{sr.passed}</span>}
        </div>
      </div>
    </div>
  );
}

function Crest() {
  return (
    <div className="crest" aria-hidden="true">
      <span />
      <svg aria-hidden="true" viewBox="0 0 112 80">
        {[false, true].map((mirror) => (
          <g
            key={String(mirror)}
            fill="currentColor"
            transform={mirror ? "translate(112 0) scale(-1 1)" : ""}
          >
            <path d="M53 71Q9 60 18 19Q9 61 54 73" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <g key={i} transform={`rotate(${i * 15} 56 32) translate(0 0)`}>
                <path d="M51 71Q41 72 36 63Q46 63 51 71M49 71Q40 80 29 73Q39 70 49 71" />
              </g>
            ))}
          </g>
        ))}
        <path d="M56 0L59 5L56 10L53 5Z" fill="currentColor" />
        <svg aria-hidden="true" x="33" y="14" width="46" height="46" viewBox="0 0 24 24">
          <Suit index={3} />
        </svg>
      </svg>
      <span />
    </div>
  );
}

export function Felt({
  view,
  strongest,
  covered,
  online,
}: {
  view: PlayerView;
  strongest: boolean;
  covered: boolean;
  online?: boolean[];
}) {
  const right = nextSeat(view.self),
    left = nextSeat(right);
  const top = view.top;
  const turn = view.turn;
  const self = turn === view.self;
  const end = turn === null;
  const winning = strongest ? view.strongest : undefined;
  const status = winning
    ? winning.length === 1
      ? sr.strongestCard
      : sr.strongestGroup
    : end
      ? top
        ? sr.finished(view.players[top.seat] as string)
        : view.phase === "finished"
          ? sr.errors.MATCH_FINISHED
          : sr.errors.DEAL_NOT_ACTIVE
      : self && !covered
        ? top
          ? sr.yourTurn
          : sr.yourLead
        : sr.turn(view.players[turn] as string);
  return (
    <section className="rail">
      <div className="felt">
        <div className="opponents">
          {[left, right].map((seat) => (
            <div key={seat} className="opponent">
              <Player view={view} seat={seat} offline={online?.[seat] === false} />
              <Backs count={view.counts[seat]} />
            </div>
          ))}
        </div>
        <div className="center-play" aria-live="polite">
          {winning || top ? (
            <>
              <div className="pile">
                {(winning ?? top?.cardIds ?? []).map((id, i, cards) => (
                  <div
                    key={id}
                    style={{ transform: `rotate(${(i - (cards.length - 1) / 2) * 5}deg)` }}
                  >
                    <Card id={id} />
                  </div>
                ))}
              </div>
              <div className="played">
                {top && <>{sr.kinds[top.kind]} · </>}
                {sr.played(view.players[top?.seat ?? turn ?? view.self] as string)}
              </div>
            </>
          ) : (
            <Crest />
          )}
          <h1>{status}</h1>
          {!winning && !end && !top && self && !covered && (
            <p>
              {view.mustInclude4H ? (
                <>
                  {sr.open} <b className="mini-four">{sr.four}</b> {sr.openEnd}
                </>
              ) : (
                sr.leading
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
