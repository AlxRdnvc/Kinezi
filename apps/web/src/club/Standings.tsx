import { type Standings, standings } from "@kinezi/protocol";
import { useEffect, useState } from "react";
import { Grain } from "../design/Grain.tsx";
import { sr } from "../i18n/sr.ts";
import { Mini } from "./Players.tsx";
import "./standings.css";

const t = sr.standings;
export function Stats({ personal = false }: { personal?: boolean }) {
  const [family, setFamily] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [rows, setRows] = useState<Standings>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch(
          family ? "/api/v1/standings?group=radanovici" : "/api/v1/standings",
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (!res.ok) throw Error("UNAVAILABLE");
        const payload = await res.json();
        if (controller.signal.aborted) return;
        setAllowed(payload.familyAccess === true);
        setRows(standings.parse(payload.data));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [family]);
  function switchBoard(value: boolean) {
    if (value === family) return;
    setFailed(false);
    setRows(undefined);
    setFamily(value);
  }
  return (
    <>
      {allowed ? (
        <div className="board-switch">
          <button type="button" aria-pressed={!family} onClick={() => switchBoard(false)}>
            {t.general}
          </button>
          <button type="button" aria-pressed={family} onClick={() => switchBoard(true)}>
            {t.family}
          </button>
        </div>
      ) : (
        <h3>{t.general}</h3>
      )}
      <StatsRows failed={failed} rows={rows} personal={personal} />
    </>
  );
}
function Rank({ value }: { value: number }) {
  return (
    <span className="rank" data-medal={value <= 3 ? value : undefined}>
      {value <= 3 && (
        <svg aria-hidden="true" viewBox="0 0 54 54" fill="currentColor">
          {[1, -1].map((side) => (
            <g key={side} transform={side === 1 ? undefined : "translate(54 0) scale(-1 1)"}>
              <path d="M31 51C7 49 -3 23 16 6C-1 24 8 48 31 50Z" />
              {[-53, -38, -23, -8, 7, 22, 37, 52, 67].map((angle) => (
                <g key={angle} transform={`rotate(${angle} 27 27)`}>
                  <path d="M6 27 Q0 23 2 18 Q7 21 6 27M6 27Q6 21 11 19Q11 24 6 27" />
                </g>
              ))}
            </g>
          ))}
        </svg>
      )}
      {value}
    </span>
  );
}
function StatsRows({
  failed,
  rows,
  personal,
}: {
  failed: boolean;
  rows: Standings | undefined;
  personal: boolean;
}) {
  if (failed) return <p role="alert">{sr.club.unavailable}</p>;
  if (!rows) return <p role="status">{sr.club.loading}</p>;
  const visible = personal ? rows.filter((r) => r.self) : rows;
  if (!visible.length) return <p>{personal ? t.first : t.empty}</p>;
  return (
    <div className="standings">
      {visible.map((row) => (
        <div key={row.name} className={row.self ? "standing leather mine" : "standing leather"}>
          <Grain />
          <div className="standing-head">
            <Rank value={row.rank} />
            <Mini photo={row.photo} />
            <strong>{personal ? t.personal : row.name}</strong>
            {!personal && row.self && <span className="me">{sr.you}</span>}
          </div>
          <dl>
            {[
              [t.games, row.matches],
              [t.wins, row.wins + row.draws],
              [t.seconds, row.seconds],
              [t.thirds, row.thirds],
              [
                t.position,
                ((row.wins + row.draws + 2 * row.seconds + 3 * row.thirds) / row.matches)
                  .toFixed(2)
                  .replace(".", ","),
              ],
              [
                t.rate,
                `${((100 * (row.wins + row.draws)) / row.matches).toFixed(1).replace(".", ",")}%`,
              ],
              [t.deals, row.deals],
              [t.stars, (row.deals / row.matches).toFixed(2).replace(".", ",")],

              [t.total, row.penalties],
              [t.average, (row.penalties / row.matches).toFixed(2).replace(".", ",")],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      {!personal && <p className="note">{t.rule}</p>}
    </div>
  );
}
