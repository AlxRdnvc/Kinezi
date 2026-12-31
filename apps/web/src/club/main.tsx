import { type Member, member, name, normalizeName } from "@kinezi/protocol/identity";
import {
  ArrowRight,
  AudioLines,
  ChartNoAxesColumn,
  ChevronRight,
  CirclePlay,
  LogOut,
  UsersRound,
  Volume2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Brocade } from "../design/Brocade.tsx";
import { Grain } from "../design/Grain.tsx";
import { sr } from "../i18n/sr.ts";
import { effectsEnabled, setEffects, testSpeaker } from "../table/effects.ts";
import { CardFan, Wordmark } from "../table/Ornaments.tsx";
import { Avatars, saveAvatar } from "./Avatars.tsx";
import { History } from "./History.tsx";
import { Install } from "./Install.tsx";
import { Lobby } from "./Lobby.tsx";
import { Photo } from "./Photo.tsx";
import { Players } from "./Players.tsx";
import { ShortcutSettings } from "./Quick.tsx";
import { Stats } from "./Standings.tsx";
import "../styles.css";
import "./club.css";
import "../theme.css";
import "./suite.css";
import "../design/club.css";
import "../design/salon.css";
import "../design/royal.css";

try {
  document.documentElement.dataset.theme = localStorage.getItem("kinezi:theme") ?? "green";
} catch {}
if ("serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
if (location.hash) history.replaceState(null, "", location.pathname);
const t = sr.club;
async function request(path: string, method = "GET", username?: string) {
  const response = await fetch(`/api/v1/${path}`, {
    method,
    cache: "no-store",
    ...(username
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: username }),
        }
      : {}),
  });
  if (response.status === 401 && path === "me") return null;
  if (!response.ok) throw Error(response.status === 429 ? t.limited : t.unavailable);
  return method === "DELETE" ? null : member.parse((await response.json()).data);
}
function Club() {
  const [avatar, setAvatar] = useState<number>();
  const [player, setPlayer] = useState<Member | null>();
  const [revision, refresh] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const expired = useCallback(() => {
    history.replaceState(null, "", "/");
    setPlayer(null);
  }, []);
  useEffect(() => {
    let active = true;
    const load = () => {
      void request("me")
        .then((value) => {
          if (active) {
            setPlayer(value);
            setError("");
          }
        })
        .catch(() => {
          if (active) setError(navigator.onLine ? t.unavailable : t.offlineStart);
        });
    };
    load();
    window.addEventListener("online", load);
    return () => {
      active = false;
      window.removeEventListener("online", load);
    };
  }, []);
  async function enter(username?: string) {
    if (busy) return;
    const input = name.safeParse(username);
    if (!player && !input.success) return setError(t.hint);
    setBusy(true);
    setError("");
    try {
      if (player) {
        await request("sessions/current", "DELETE");
        expired();
      } else {
        const next = await request("login", "POST", input.data);
        history.replaceState(null, "", "/");
        if (next && !next.photo && avatar !== undefined) {
          try {
            setPlayer(await saveAvatar(avatar));
          } catch {
            setPlayer(next);
            history.replaceState({ club: { page: "profile" } }, "", "/");
            setError(sr.photo.failed);
          }
        } else setPlayer(next);
        setAvatar(undefined);
      }
      if (!("BroadcastChannel" in window)) return;
      const channel = new BroadcastChannel("kinezi-name");
      channel.postMessage("change");
      channel.close();
    } catch (e) {
      setError(
        !navigator.onLine
          ? t.offlineStart
          : e instanceof Error && e.message === t.limited
            ? t.limited
            : t.unavailable,
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const channel = new BroadcastChannel("kinezi-name");
    channel.onmessage = () => location.reload();
    return () => channel.close();
  }, []);
  if (player)
    return (
      <Lobby
        key={player.id}
        member={player}
        expired={expired}
        profile={(matches: () => void) => (
          <section className="club profile">
            {error && <p role="alert">{error}</p>}

            <Photo player={player} changed={setPlayer} />
            <div className="sound-settings leather">
              <Grain />
              <label>
                <Volume2 />
                {sr.effects}
                <input
                  type="checkbox"
                  defaultChecked={effectsEnabled()}
                  onChange={(e) => setEffects(e.target.checked)}
                />
              </label>
              <button type="button" onClick={testSpeaker}>
                <AudioLines />
                {sr.soundTest}
                <CirclePlay />
              </button>
              <ShortcutSettings />
            </div>
            <div className="account-links leather">
              <Grain />
              {normalizeName(player.name) === "cole" && (
                <details className="family-admin">
                  <summary>
                    <UsersRound />
                    <span>
                      {sr.standings.family}
                      <small>{sr.standings.manage}</small>
                    </span>
                    <ChevronRight />
                  </summary>
                  <Players changed={() => refresh((n) => n + 1)} />
                </details>
              )}
              <details className="personal">
                <summary>
                  <ChartNoAxesColumn />
                  {sr.standings.personal}
                  <ChevronRight />
                </summary>
                <Stats key={revision} personal />
              </details>
              <History open={matches} />
            </div>
            <Install />

            <button className="plain" type="button" disabled={busy} onClick={() => void enter()}>
              <LogOut />
              {t.signOut}
            </button>
          </section>
        )}
      />
    );
  return (
    <main className="club">
      <article>
        <div className="club-banner">
          <Wordmark />
          {!player && <CardFan />}
        </div>
        <div className="club-body">
          {error && <p role="alert">{error}</p>}
          {player === undefined ? (
            <button
              className="plain"
              type="button"
              disabled={!error}
              onClick={() => location.reload()}
            >
              {error ? t.retry : t.loading}
            </button>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void enter(String(new FormData(e.currentTarget).get("name") ?? ""));
              }}
            >
              <h1>{t.join}</h1>
              <label>
                {t.name}
                <input
                  name="name"
                  autoComplete="username"
                  placeholder={t.hint}
                  maxLength={48}
                  required
                />
              </label>
              <Avatars disabled={busy} choose={setAvatar} />
              <p>{t.notice}</p>
              <button className="primary" disabled={busy} type="submit">
                {t.enter}
                <ArrowRight />
              </button>
            </form>
          )}
        </div>
      </article>
    </main>
  );
}
const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <>
      <Brocade />
      <Club />
    </>,
  );
