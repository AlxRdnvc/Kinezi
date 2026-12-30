import { directoryMembers, normalizeName } from "@kinezi/protocol/identity";
import { useEffect, useState } from "react";
import { Grain } from "../design/Grain.tsx";
import { sr } from "../i18n/sr.ts";
import { Portrait } from "../table/Portrait.tsx";

export function Mini({ photo, seat = 0 }: { photo: string | null | undefined; seat?: number }) {
  return (
    <div className="mini-face">
      {photo ? <img src={`/api/v1/photo/${photo}`} alt="" /> : <Portrait seat={seat} />}
    </div>
  );
}

export function Players({
  online,
  self,
  changed,
}: {
  online?: Set<string>;
  self?: string;
  changed?: () => void;
}) {
  const [selected, select] = useState("");
  const [blocked, setBlocked] = useState(false);
  const t = sr.lobby;
  async function erase(id: string) {
    if (!window.confirm(t.confirmErase)) return;
    setBusy(true);
    setBlocked(false);
    setFailed(false);
    try {
      const res = await fetch(`/api/v1/players/${id}`, { method: "DELETE" });
      if (res.status === 409) return setBlocked(true);
      if (!res.ok) throw Error();
      setPlayers((rows) => rows?.filter((p) => p.id !== id));
      select("");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const [players, setPlayers] = useState<ReturnType<typeof directoryMembers.parse>>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/v1/players", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) throw Error();
        const rows = directoryMembers.parse((await res.json()).data);
        if (!controller.signal.aborted) {
          setPlayers(rows);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, []);
  async function update(id: string, family: boolean) {
    const previous = players;
    setPlayers((old) => old?.map((p) => (p.id === id ? { ...p, family } : p)));
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/v1/family", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, family }),
      });
      if (!res.ok) throw Error();

      changed?.();
    } catch {
      setPlayers(previous);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const groups = online
    ? [true, false].map((present) => ({
        present,
        rows: players?.filter((p) => online.has(p.id) === present),
      }))
    : [{ present: false, rows: players }];
  return (
    <div className="roster">
      {failed && <p role="alert">{sr.club.unavailable}</p>}
      {!players && !failed && <p role="status">{sr.club.loading}</p>}
      {groups.map(
        ({ present, rows }) =>
          rows && (
            <div key={String(present)} className="people" data-present={present}>
              {online && (
                <h2>
                  {present ? sr.online : sr.offline} · {rows.length}
                </h2>
              )}
              {!!rows.length && (
                <div className={online ? "leather names" : "names"}>
                  {online && <Grain />}
                  {rows.map((p) =>
                    online && p.family !== undefined && normalizeName(p.name) !== "cole" ? (
                      <div key={p.id}>
                        <button
                          className="friend"
                          type="button"
                          aria-expanded={selected === p.id}
                          onClick={() => {
                            select(selected === p.id ? "" : p.id);
                            setBlocked(false);
                          }}
                        >
                          <Mini photo={p.photo} />
                          <strong>{p.name}</strong>
                          <small data-present={online.has(p.id)}>
                            {online.has(p.id) ? sr.online : sr.offline}
                          </small>
                          <span aria-hidden="true">⋯</span>
                        </button>
                        {selected === p.id && (
                          <div className="erase">
                            {blocked && <span role="alert">{t.seatedError}</span>}
                            <button type="button" disabled={busy} onClick={() => void erase(p.id)}>
                              {t.erase} · {p.name}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="friend" key={p.id}>
                        <Mini photo={p.photo} />
                        <strong>{p.name}</strong>
                        {p.id === self && <b className="me">{sr.you}</b>}
                        {online ? (
                          <small data-present={online.has(p.id)}>
                            {online.has(p.id) ? sr.online : sr.offline}
                          </small>
                        ) : (
                          <input
                            type="checkbox"
                            aria-label={p.name}
                            checked={!!p.family}
                            disabled={busy || normalizeName(p.name) === "cole"}
                            onChange={(e) => void update(p.id, e.target.checked)}
                          />
                        )}
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>
          ),
      )}
    </div>
  );
}
