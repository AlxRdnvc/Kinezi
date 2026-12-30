import { type MatchHistory, matchHistory } from "@kinezi/protocol";
import { ChevronRight, History as Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { sr } from "../i18n/sr.ts";
import { Dialog, Scores } from "../table/Dialogs.tsx";

const date = new Intl.DateTimeFormat("sr-Latn-RS", { dateStyle: "medium", timeStyle: "short" });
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
  if (failed) return <p role="alert">{sr.club.unavailable}</p>;
  if (!rows) return <p role="status">{sr.club.loading}</p>;
  if (!rows.length) return <p>{sr.lobby.noResults}</p>;
  if (selected)
    return (
      <>
        <button type="button" className="plain" onClick={() => setSelected(undefined)}>
          {sr.lobby.allResults}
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
export function History({ tab = false }: { tab?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="history-button" type="button" onClick={() => setOpen(true)}>
        <Clock />
        {tab ? sr.lobby.matches : sr.lobby.history}
        {!tab && <ChevronRight />}
      </button>
      {open &&
        createPortal(
          <Dialog title={sr.lobby.history} close={() => setOpen(false)}>
            <Results />
          </Dialog>,
          document.body,
        )}
    </>
  );
}
