import { nextSeat, type Seat } from "@kinezi/engine";
import { Layers } from "lucide-react";
import { Speech } from "../club/Quick.tsx";
import { Trim } from "../design/Trim.tsx";
import { sr } from "../i18n/sr.ts";
import { Backs, Card } from "./Card.tsx";
import { ClubMark, Corners } from "./Ornaments.tsx";
import { Portrait } from "./Portrait.tsx";
import type { PlayerView } from "./view.ts";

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
        {name && <Speech name={name} />}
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

export function Felt({
  view,
  strongest,
  covered,
  online,
  arrival,
  notice,
}: {
  view: PlayerView;
  strongest: boolean;
  covered: boolean;
  online?: boolean[];
  arrival?: string;
  notice?: string;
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
      <Trim />
      <Corners />
      <div className="felt">
        <div className="crest" aria-hidden="true">
          <ClubMark />
        </div>
        <div className="opponents">
          {[left, right].map((seat) => (
            <div key={seat} className="opponent">
              <Player view={view} seat={seat} offline={online?.[seat] === false} />
              <Backs count={view.counts[seat]} />
            </div>
          ))}
        </div>
        <div className="center-play" aria-live="polite">
          {(winning || top) && (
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
                {view.players[top?.seat ?? turn ?? view.self]}
                {top && <span> · {sr.kinds[top.kind]}</span>}
              </div>
            </>
          )}

          {!winning && !end && !top && self && !covered && !arrival && !notice && (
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
          <h1>
            {arrival && <span className="watch-notice">{sr.lobby.watching(arrival)}</span>}
            <span>{!winning && !end && notice ? notice : status}</span>
          </h1>
        </div>
      </div>
    </section>
  );
}
