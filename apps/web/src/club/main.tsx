import {
  type Account,
  account,
  avatar,
  type Identity,
  identity,
  issued,
  name,
} from "@kinezi/protocol/identity";
import { Check, Copy, KeyRound, LogOut, UserPlus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { en } from "../i18n/en.ts";
import { Suit } from "../table/Card.tsx";
import { History } from "./History.tsx";
import { Lobby } from "./Lobby.tsx";
import { ShareLink } from "./ShareLink.tsx";
import { Stats } from "./Standings.tsx";
import "../styles.css";
import "./club.css";

if ("serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
}
const t = en.club;
const initialTable = location.hash.startsWith("#table=") ? location.hash : "";
const initialInvite = new URLSearchParams(location.hash.slice(1)).get("invite") ?? "";
if (location.hash) history.replaceState(null, "", location.pathname);
window.addEventListener("hashchange", () => {
  // A link opened in the same tab can change only the fragment.
  if (location.hash.startsWith("#table=") || location.hash.startsWith("#invite="))
    location.reload();
});

function token(input: string) {
  const value = input.trim();
  if (!value.includes("#")) return value;
  return new URLSearchParams(value.split("#")[1]).get("invite") ?? "";
}

async function request(path: string, method = "GET", data?: unknown) {
  const response = await fetch(`/api/v1/${path}`, {
    method,
    cache: "no-store",
    ...(data
      ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }
      : {}),
  });
  if (response.status === 401 && path === "me") return null;
  const body = await response.json();
  if (!response.ok || !body.ok)
    throw new Error(
      (
        { 400: t.invalid, 403: t.denied, 409: t.conflict, 429: t.limited } as Record<number, string>
      )[response.status] ?? t.unavailable,
    );
  return body.data as unknown;
}

function CopyValue({
  label,
  value,
  invitation,
}: {
  label: string;
  value: string;
  invitation?: boolean;
}) {
  const [feedback, setFeedback] = useState("");
  return (
    <div className="copy-value">
      <label>
        {label}
        <input onFocus={(event) => event.target.select()} readOnly value={value} />
      </label>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setFeedback(t.copied);
          } catch {
            setFeedback(t.copyFail);
          }
        }}
      >
        {feedback === t.copied ? <Check /> : <Copy />}
        {feedback === t.copied ? t.copied : t.copy}
      </button>
      {invitation && <ShareLink kind="invite" url={value} />}
      {feedback === t.copyFail && <p role="status">{feedback}</p>}
    </div>
  );
}
function Club() {
  const [accountVisible, setAccountVisible] = useState(false);
  const expired = useCallback(() => {
    setProfile(null);
    setAccountVisible(false);
    setLink(null);
    setConfirm(false);
    setRecover(true);
    history.replaceState(null, "", "/");
  }, []);
  const [profile, setProfile] = useState<Account | null>();
  const [issuedCode, setIssuedCode] = useState<Identity | null>(null);
  const [link, setLink] = useState<{ id: string; value: string } | null>(null);
  const [recover, setRecover] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [suit, setSuit] = useState(3);
  async function load() {
    const info = await request("me");
    setProfile(info ? account.parse(info) : null);
  }
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(
        e instanceof Error && Object.values(t).some((v) => v === e.message)
          ? e.message
          : t.unavailable,
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let stopped = false;
    async function connect() {
      try {
        const info = await request("me");
        if (stopped) return;
        setProfile(info ? account.parse(info) : null);
        setError("");
      } catch {
        if (stopped) return;
        if (!navigator.onLine) {
          setError(t.offlineStart);
          window.addEventListener("online", connect, { once: true });
        } else setError(t.unavailable);
      }
    }
    void connect();
    return () => {
      stopped = true;
      window.removeEventListener("online", connect);
    };
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = String(form.get("credential") ?? "");
    await run(async () => {
      if (!recover && input.includes("#table=")) throw Error(t.tableInviteError);
      const display = name.safeParse(form.get("name"));
      if (!recover && !display.success) throw Error(t.invalid);
      const data = recover
        ? await request("sessions/recover", "POST", { recoveryCode: input.trim() })
        : await request("profiles", "POST", {
            name: display.data,
            invite: token(input),
            avatar: avatar.options[suit],
          });
      setIssuedCode(identity.parse(data));
    });
  }
  const player = profile?.player;
  const emblem = player?.avatar ? avatar.options.indexOf(player.avatar) : suit;
  return (
    <>
      {player && !issuedCode && (
        <div hidden={accountVisible}>
          <Lobby
            player={player.id}
            showAccount={() => {
              setAccountVisible(true);
              void run(load);
            }}
            expired={expired}
            initial={initialTable}
          />
        </div>
      )}
      {(!player || accountVisible || issuedCode) && (
        <main className="club">
          <article>
            <div className="brand">
              <Suit index={3} />
              {en.title}
            </div>
            <div className="seals" aria-hidden="true">
              {[0, 1, 2, 3].map((n) => (
                <Suit key={n} index={n} />
              ))}
            </div>
            <div className="club-body">
              <small>{player ? (player.owner ? t.owner : t.member) : t.label}</small>
              {issuedCode ? (
                <section>
                  <h1>{t.save}</h1>
                  <p>{t.saveHelp}</p>
                  <CopyValue label={t.code} value={issuedCode.recoveryCode} />
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await load();
                        setIssuedCode(null);
                      })
                    }
                  >
                    <Check />
                    {t.saved}
                  </button>
                </section>
              ) : profile === undefined ? (
                <section>
                  <h1>{t.loading}</h1>
                  {error && (
                    <button type="button" onClick={() => run(load)}>
                      {t.retry}
                    </button>
                  )}
                </section>
              ) : profile && player ? (
                <section>
                  <button type="button" className="plain" onClick={() => setAccountVisible(false)}>
                    {en.lobby.back}
                  </button>
                  <h1 className="club-name">
                    <Suit index={emblem} />
                    {player.name}
                  </h1>
                  {confirm ? (
                    <>
                      <h2>{t.confirm}</h2>
                      <p>{t.warning}</p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await request("sessions/current", "DELETE");
                            setConfirm(false);
                            setProfile(null);
                            setRecover(true);
                            setLink(null);
                          })
                        }
                      >
                        {t.signOut}
                      </button>
                      <button type="button" className="plain" onClick={() => setConfirm(false)}>
                        {en.cancel}
                      </button>
                    </>
                  ) : (
                    <>
                      <Stats personal />
                      <History />
                      {player.owner ? (
                        <>
                          <h2>{t.inviteTitle}</h2>
                          <p>{t.expiry}</p>
                          <button
                            type="button"
                            disabled={busy}
                            className="primary"
                            onClick={() =>
                              run(async () => {
                                const invite = issued.parse(
                                  await request("invitations", "POST", { kind: "club" }),
                                );
                                setLink({
                                  id: invite.id,
                                  value: `${location.origin}/#invite=${invite.token}`,
                                });
                                await load();
                              })
                            }
                          >
                            <UserPlus />
                            {t.issue}
                          </button>
                          {link && (
                            <CopyValue
                              invitation
                              key={link.id}
                              label={t.issued}
                              value={link.value}
                            />
                          )}
                          <h2>{t.active}</h2>
                          {!profile.invitations.length && <p>{t.empty}</p>}
                          {profile.invitations.map((item) => (
                            <div className="invitation" key={item.id}>
                              <span>
                                {item.id.slice(0, 8)}
                                <br />
                                {t.expires} {new Date(item.expiresAt).toLocaleString()}
                              </span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  run(async () => {
                                    await request(`invitations/${item.id}`, "DELETE");
                                    if (link?.id === item.id) setLink(null);
                                    await load();
                                  })
                                }
                              >
                                {t.revoke}
                              </button>
                            </div>
                          ))}
                        </>
                      ) : (
                        <p>{t.memberInfo}</p>
                      )}
                      <button type="button" className="plain" onClick={() => setConfirm(true)}>
                        <LogOut />
                        {t.signOut}
                      </button>
                    </>
                  )}
                </section>
              ) : (
                <form key={String(recover)} onSubmit={submit}>
                  <h1>{recover ? t.recover : initialTable ? t.tableGuest : t.join}</h1>
                  {recover && <p>{t.recoverHelp}</p>}
                  {!recover && initialTable && <p>{t.tableGuestHelp}</p>}
                  <label>
                    {recover ? t.code : t.invite}
                    <input
                      type="password"
                      name="credential"
                      required
                      autoComplete="off"
                      defaultValue={recover ? "" : initialInvite}
                    />
                  </label>
                  {!recover && (
                    <>
                      <label>
                        {t.name}
                        <input
                          required
                          name="name"
                          maxLength={48}
                          autoComplete="nickname"
                          placeholder={t.hint}
                        />
                      </label>
                      <fieldset>
                        <legend>{t.mark}</legend>
                        <div className="suit-choice">
                          {avatar.options.map((a, index) => (
                            <button
                              key={a}
                              aria-pressed={suit === index}
                              aria-label={t.emblems[index]}
                              type="button"
                              onClick={() => setSuit(index)}
                            >
                              <Suit index={index} />
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    </>
                  )}
                  <button type="submit" disabled={busy} className="primary">
                    {recover ? <KeyRound /> : <UserPlus />}
                    {recover ? t.recover : t.create}
                  </button>
                  <button
                    type="button"
                    className="plain"
                    onClick={() => {
                      setRecover(!recover);
                      setError("");
                    }}
                  >
                    {recover ? t.useInvite : t.recover}
                  </button>
                </form>
              )}
              {error && <p role="alert">{error}</p>}
            </div>
          </article>
        </main>
      )}
    </>
  );
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<Club />);
