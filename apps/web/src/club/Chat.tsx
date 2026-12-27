import { useLayoutEffect, useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Socket } from "socket.io-client";
import { MessageCircle, Send, X } from "lucide-react";
import { chatLog, chatMessage, type ChatMessage } from "@kinezi/protocol/lobby";
import { sr } from "../i18n/sr.ts";
import "./chat.css";

const t = sr.chat;
const clock = new Intl.DateTimeFormat("sr-Latn-RS", { hour: "2-digit", minute: "2-digit" });
export function Chat({
  socket,
  connected,
  table = false,
}: {
  socket: RefObject<Socket | null>;
  connected: boolean;
  table?: boolean;
}) {
  const title = table ? t.table : t.lobby;
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [preview, setPreview] = useState<ChatMessage | null>(null);
  const [unread, setUnread] = useState(0);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const retry = useRef<{ clientId: string; text: string } | null>(null);
  const bottom = useRef(true);
  useEffect(() => {
    const client = socket.current;
    if (!connected || !client) return;
    let disposed = false;
    const receive = (raw: unknown) => {
      const result = chatMessage.safeParse(raw);
      if (!result.success) return;
      setMessages((old) => [...old, result.data].slice(-50));
      if (!dialog.current?.open) {
        setPreview(result.data);
        setUnread((n) => Math.min(n + 1, 50));
      }
    };
    client.on("chat:message", receive);
    client.timeout(5000).emit("chat:sync", (error: unknown, raw: unknown) => {
      if (disposed || error) return;
      const data = chatLog.safeParse(raw);
      if (data.success) setMessages(data.data);
    });
    return () => {
      disposed = true;
      client.off("chat:message", receive);
    };
  }, [socket, connected]);
  useEffect(() => {
    if (!preview) return;
    const timer = window.setTimeout(() => setPreview(null), 3500);
    return () => window.clearTimeout(timer);
  }, [preview]);
  useLayoutEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    setPreview(null);
    setUnread(0);
    bottom.current = true;
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open]);
  const last = messages.at(-1)?.id;
  useLayoutEffect(() => {
    if ((last || pending) && bottom.current && log.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [last, pending]);
  async function submit() {
    const client = socket.current;
    const text = draft.trim();
    if (!client?.connected || pending || !text) return;
    if (retry.current?.text !== text) retry.current = { clientId: crypto.randomUUID(), text };
    bottom.current = true;
    setPending(true);
    setFailed(false);
    try {
      const accepted = await client.timeout(5000).emitWithAck("chat:send", retry.current);
      if (accepted !== true) throw Error("REJECTED");
      retry.current = null;
      setDraft("");
      bottom.current = true;
      if (log.current) log.current.scrollTop = log.current.scrollHeight;
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      {preview &&
        !open &&
        createPortal(
          <div className="chat-preview" role="status">
            <strong>{preview.author.name}</strong> {preview.text}
          </div>,
          document.body,
        )}
      <button
        className="chat-toggle"
        type="button"
        aria-label={title}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      >
        <MessageCircle />
        {unread > 0 && <b aria-live="polite">{unread}</b>}
      </button>
      {open &&
        createPortal(
          <dialog
            className="chat-sheet"
            ref={dialog}
            aria-label={title}
            onClose={() => setOpen(false)}
          >
            <div className="chat-heading">
              <h2>{title}</h2>
              <button type="button" aria-label={sr.close} onClick={() => dialog.current?.close()}>
                <X />
              </button>
            </div>
            <div
              className="chat-log"
              role="log"
              ref={log}
              onScroll={(event) => {
                const el = event.currentTarget;
                bottom.current = el.scrollHeight - el.clientHeight - el.scrollTop < 36;
              }}
            >
              {!pending && !messages.length && <p>{t.empty}</p>}
              {messages.map((m) => (
                <div key={m.id}>
                  <strong>{m.author.name}</strong>{" "}
                  <time dateTime={m.sentAt}>{clock.format(new Date(m.sentAt))}</time>
                  <p dir="auto">{m.text}</p>
                </div>
              ))}
              {pending && (
                <div aria-busy="true">
                  <strong>{sr.pending}</strong>
                  <p dir="auto">{draft.trim()}</p>
                </div>
              )}
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              {!connected ? (
                <p role="status">{sr.connecting}</p>
              ) : (
                failed && <p role="alert">{t.failed}</p>
              )}
              <input
                aria-label={t.message}
                placeholder={t.message}
                value={draft}
                autoComplete="off"
                readOnly={pending}
                maxLength={500}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setFailed(false);
                }}
              />
              <button
                type="submit"
                className="primary"
                aria-label={t.send}
                disabled={pending || !connected || !draft.trim()}
              >
                <Send />
              </button>
            </form>
          </dialog>,
          document.body,
        )}
    </>
  );
}
