import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { standings, type Standings } from "@kinezi/protocol";
import { sr } from "../i18n/sr.ts";
import { Dialog } from "../table/Dialogs.tsx";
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
      {!personal && <p className="note">{t.rule}</p>}
      {visible.map((row) => (
        <div key={row.name} className={row.self ? "standing mine" : "standing"}>
          <div className="standing-head">
            <span>#{row.rank}</span>
            <Mini photo={row.photo} />
            <strong>{personal ? t.personal : row.name}</strong>
            {!personal && row.self && <span>{sr.you}</span>}
          </div>
          <dl>
            {[
              [t.games, row.matches],
              [t.wins, row.wins + row.draws],
              [t.seconds, row.seconds],
              [t.thirds, row.thirds],
              [
                t.rate,
                `${((100 * (row.wins + row.draws)) / row.matches).toFixed(1).replace(".", ",")}%`,
              ],
              [t.deals, row.deals],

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
    </div>
  );
}

export function Leaderboard() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="history-button" onClick={() => setOpen(true)}>
        <Trophy />
        {t.title}
      </button>
      {open && (
        <Dialog title={t.title} close={() => setOpen(false)}>
          <Stats />
        </Dialog>
      )}
    </>
  );
}
