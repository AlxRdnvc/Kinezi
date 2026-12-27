import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Socket } from "socket.io-client";
import { Headphones, Mic, MicOff, PhoneOff } from "lucide-react";
import { Dialog } from "../table/Dialogs.tsx";
import { sr } from "../i18n/sr.ts";
import { testSpeaker } from "../table/effects.ts";
import { Call, type Speaker } from "./call.ts";
import "./voice.css";

const t = sr.voice;
export function useVoice(
  socket: RefObject<Socket | null>,
  player: string,
  game: string | null,
  connected: boolean,
) {
  const call = useRef<Call | null>(null);
  const [table, setTable] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [members, setMembers] = useState<Speaker[]>([]);
  const [muted, setMuted] = useState(false);
  const [deaf, setDeaf] = useState(false);
  const leave = useCallback(() => {
    call.current?.stop();
    call.current = null;
    setTable(null);
    setMembers([]);
    setMuted(false);
    setDeaf(false);
  }, []);
  useEffect(() => {
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      call.current?.stop();
    };
  }, [leave]);
  useEffect(() => {
    if (table && (!connected || (game && table !== game))) leave();
  }, [game, connected, leave, table]);
  async function join() {
    if (!socket.current?.connected || !game || call.current) return;
    setError("");
    setTable(game);
    let instance: Call | undefined;
    const fail = (reason?: string) => {
      if (!instance || call.current === instance) {
        leave();
        setError(
          reason === "unsupported"
            ? t.unsupported
            : reason === "NotAllowedError" || reason === "SecurityError"
              ? t.permission
              : reason === "NotReadableError"
                ? t.busy
                : reason === "NotFoundError"
                  ? t.missing
                  : reason === "duplicate"
                    ? t.duplicate
                    : reason === "limit"
                      ? t.limit
                      : t.error,
        );
        setOpen(true);
      }
    };
    try {
      instance = new Call(socket.current, player, setMembers, fail);
      call.current = instance;
      await instance.join(game);
    } catch (e) {
      fail(e instanceof DOMException ? e.name : e instanceof Error ? e.message : undefined);
    }
  }
  const active = members.find((m) => m.speaking);
  const button =
    game || table ? (
      <>
        <button
          type="button"
          className="voice-toggle"
          aria-label={t.title}
          title={active?.name ?? t.title}
          data-live={!!table}
          data-speaking={!!active}
          onClick={() => setOpen(true)}
        >
          {muted ? <MicOff /> : <Mic />}
        </button>
        {open &&
          createPortal(
            <Dialog title={t.title} close={() => setOpen(false)}>
              <div className="voice-panel">
                {error && <p role="alert">{error}</p>}
                <button
                  type="button"
                  onClick={() => {
                    call.current?.unlock();
                    testSpeaker();
                  }}
                >
                  {sr.soundTest}
                </button>
                {!table ? (
                  <>
                    <p>{t.notice}</p>
                    <button className="primary" type="button" disabled={!connected} onClick={join}>
                      {t.join}
                    </button>
                  </>
                ) : (
                  <>
                    {!members.length && <p>{t.wait}</p>}
                    {members.length === 1 && <p role="status">{sr.alone}</p>}
                    {members.length > 1 && (
                      <button type="button" onClick={() => call.current?.unlock()}>
                        {sr.unlock}
                      </button>
                    )}
                    {members.map((m) => (
                      <div
                        key={m.id}
                        className="voice-person"
                        data-connected={m.connected}
                        data-speaking={m.speaking}
                      >
                        <strong>{m.name}</strong>
                        <span>
                          {m.muted
                            ? t.muted
                            : !m.connected
                              ? sr.connecting
                              : m.speaking
                                ? t.speaking
                                : t.live}
                          {m.relay ? ` · ${t.relay}` : ""}
                          {m.deafened ? ` · ${t.deaf}` : ""}
                        </span>
                      </div>
                    ))}
                    {!!members.length && (
                      <>
                        <button
                          type="button"
                          aria-pressed={muted}
                          onClick={() => {
                            call.current?.status(!muted, deaf);
                            setMuted(!muted);
                          }}
                        >
                          {muted ? <MicOff /> : <Mic />}
                          {muted ? t.unmute : t.mute}
                        </button>
                        <button
                          type="button"
                          aria-pressed={deaf}
                          onClick={() => {
                            call.current?.status(muted, !deaf);
                            setDeaf(!deaf);
                          }}
                        >
                          <Headphones />
                          {deaf ? t.hear : t.silence}
                        </button>
                      </>
                    )}
                    {members.some((m) => m.id !== player && !m.relay) && (
                      <button type="button" onClick={() => call.current?.fallback()}>
                        {t.fallback}
                      </button>
                    )}
                    <button type="button" onClick={leave}>
                      <PhoneOff />
                      {t.leave}
                    </button>
                  </>
                )}
              </div>
            </Dialog>,
            document.body,
          )}
      </>
    ) : null;
  return { button, leave };
}
