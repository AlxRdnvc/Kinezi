import { useEffect, useState } from "react";
import { matchHistory, type MatchHistory } from "@kinezi/protocol";
import { ChevronRight, History as Clock } from "lucide-react";
import { Dialog, Scores } from "../table/Dialogs.tsx";
import { en } from "../i18n/en.ts";

const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
function Results() {
  const [rows, setRows] = useState<MatchHistory>();
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<MatchHistory[number]>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/v1/history", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw Error("UNAVAILABLE");
        setRows(matchHistory.parse((await response.json()).data));
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, []);
  if (failed) return <p role="alert">{en.club.unavailable}</p>;
  if (!rows) return <p role="status">{en.club.loading}</p>;
  if (!rows.length) return <p>{en.lobby.noResults}</p>;
  if (selected)
    return (
      <>
        <button type="button" className="plain" onClick={() => setSelected(undefined)}>
          {en.lobby.allResults}
        </button>
        <p className="note">{date.format(new Date(selected.finishedAt))}</p>
        <Scores view={{ ...selected, phase: "finished", deal: 9, turn: null, top: null }} />
      </>
    );
  return (
    <div className="history-list">
      {rows.map((row) => (
        <button type="button" key={row.id} onClick={() => setSelected(row)}>
          <span>
            <small>{date.format(new Date(row.finishedAt))}</small>
            <strong>{row.players.join(" · ")}</strong>
            {row.totals.join(" · ")}
          </span>
          <ChevronRight />
        </button>
      ))}
    </div>
  );
}
export function History() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="history-button" type="button" onClick={() => setOpen(true)}>
        <Clock />
        {en.lobby.history}
      </button>
      {open && (
        <Dialog title={en.lobby.history} close={() => setOpen(false)}>
          <Results />
        </Dialog>
      )}
    </>
  );
}
