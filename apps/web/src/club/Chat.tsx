import { useLayoutEffect, useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Socket } from "socket.io-client";
import { MessageCircle, Send, Smile, X, CheckCheck, ArrowDown } from "lucide-react";
import { chatLog, chatMessage, type ChatMessage } from "@kinezi/protocol/lobby";
import { sr } from "../i18n/sr.ts";
import "./chat.css";

type Outgoing = { clientId: string; text: string };
const t = sr.chat;
const clock = new Intl.DateTimeFormat("sr-Latn-RS", { hour: "2-digit", minute: "2-digit" });
export function Chat({
  player,
  socket,
  connected,
  composer,
  table = false,
}: {
  player?: string | undefined;
  socket: RefObject<Socket | null>;
  connected: boolean;
  composer?: HTMLDivElement | null;
  table?: boolean;
}) {
  const title = table ? t.table : t.lobby;
  const dialog = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [preview, setPreview] = useState<ChatMessage | null>(null);
  const [unread, setUnread] = useState(0);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<Outgoing[]>([]);
  const [quick, setQuick] = useState(false);
  const [below, setBelow] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // Keep the input mounted across history toggles and keyboard resizes.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!composer || !viewport) return;
    let frame = 0;
    const follow = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (document.activeElement !== input.current || viewport.scale !== 1) return;
        const delta =
          composer.getBoundingClientRect().bottom - viewport.offsetTop - viewport.height;
        if (delta > 0) {
          input.current?.scrollIntoView({ block: "nearest" });
          window.scrollBy(0, delta + 4);
        }
      });
    };
    viewport.addEventListener("resize", follow);
    composer.addEventListener("focusin", follow);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", follow);
      composer.removeEventListener("focusin", follow);
    };
  }, [composer]);
  useEffect(() => {
    if (!table || (!open && !quick)) return;
    const dismiss = () => {
      setOpen(false);
      setQuick(false);
    };
    const outside = (event: Event) => {
      const node = event.target;
      if (
        node instanceof Node &&
        !dialog.current?.contains(node) &&
        !toggle.current?.contains(node) &&
        !composer?.contains(node)
      )
        dismiss();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (dialog.current?.contains(document.activeElement)) toggle.current?.focus();
        dismiss();
      }
    };
    let timeout = 0;
    const panel = dialog.current;
    const reset = () => {
      clearTimeout(timeout);
      timeout = window.setTimeout(() => {
        if (
          panel?.contains(document.activeElement) ||
          (window.matchMedia("(hover:hover)").matches && panel?.matches(":hover")) ||
          document.activeElement === input.current
        )
          reset();
        else dismiss();
      }, 12000);
    };
    reset();
    panel?.addEventListener("scroll", reset, true);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      clearTimeout(timeout);
      panel?.removeEventListener("scroll", reset, true);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [table, open, quick, composer]);
  const [failed, setFailed] = useState<Outgoing[]>([]);
  const bottom = useRef(true);
  useEffect(() => {
    const client = socket.current;
    if (!connected || !client) return;
    let disposed = false;
    const receive = (raw: unknown) => {
      const result = chatMessage.safeParse(raw);
      if (!result.success) return;
      setMessages((old) => [...old, result.data].slice(-50));
      if (result.data.author.id === player) return;
      if (dialog.current?.open && !bottom.current) setBelow(true);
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
  }, [socket, connected, player]);
  useEffect(() => {
    if (!preview) return;
    const timer = window.setTimeout(() => setPreview(null), 5500);
    return () => window.clearTimeout(timer);
  }, [preview]);
  useLayoutEffect(() => {
    if (!open) return;
    if (!table) dialog.current?.showModal();
    setPreview(null);
    setUnread(0);
    setBelow(false);
    setQuick(false);
    bottom.current = true;
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, table]);
  const last = messages.at(-1)?.id;
  useLayoutEffect(() => {
    if ((last || pending.length) && bottom.current && log.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [last, pending]);
  async function submit(value = draft, retry?: Outgoing) {
    const client = socket.current;
    const text = value.trim();
    if (!client?.connected || !text) return;
    const entry = retry ??
      failed.find((item) => item.text === text) ?? { clientId: crypto.randomUUID(), text };
    bottom.current = true;
    setBelow(false);
    setPending((items) => [...items, entry]);
    setQuick(false);
    if (value === draft) setDraft("");
    setFailed((items) => items.filter((item) => item !== entry));
    try {
      const accepted = await client.timeout(5000).emitWithAck("chat:send", entry);
      if (accepted !== true) throw Error("REJECTED");
    } catch {
      setDraft((old) => old || text);
      setFailed((items) => [...items, entry].slice(-6));
    } finally {
      setPending((items) => items.filter((item) => item !== entry));
    }
  }
  const field = (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {!connected ? (
        <p role="status">{sr.connecting}</p>
      ) : (
        failed.length > 0 && (
          <p role="alert">
            {table ? t.unsent : t.failed}{" "}
            {table && (
              <button type="button" aria-label={sr.close} onClick={() => setFailed([])}>
                <X />
              </button>
            )}
            <button type="button" onClick={() => void submit(failed[0]?.text, failed[0])}>
              {sr.retrySend}
            </button>
          </p>
        )
      )}
      <button
        type="button"
        className="emoji-trigger"
        aria-label={sr.quick}
        aria-expanded={quick}
        onClick={() => setQuick(!quick)}
      >
        <Smile />
      </button>
      {quick && (
        <div className="emoji-row">
          {["👍", "😂", "👏", "❤️", "😮", "🔥"].map((icon) => (
            <button
              type="button"
              key={icon}
              disabled={!connected}
              onClick={() => void submit(icon)}
            >
              {icon}
            </button>
          ))}
        </div>
      )}
      {table && preview && !open && !draft && !quick && (
        <div className="chat-preview table-preview" role="status" key={preview.id}>
          <strong>{preview.author.name}</strong> <bdi>{preview.text}</bdi>
        </div>
      )}
      <input
        ref={input}
        onFocus={() => {
          setQuick(false);
          if (table) setPreview(null);
        }}
        enterKeyHint="send"
        aria-label={t.message}
        placeholder={pending.length ? sr.pending : t.message}
        value={draft}
        autoComplete="off"
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (!e.nativeEvent.isComposing) void submit();
          }
        }}
        maxLength={500}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
      />
      <button
        type="submit"
        className="primary"
        aria-label={t.send}
        onPointerDown={(event) => event.preventDefault()}
        disabled={!connected || !draft.trim()}
      >
        <Send />
      </button>
    </form>
  );
  return (
    <>
      {composer && (table || !open) && createPortal(field, composer)}
      {!table &&
        preview &&
        !open &&
        createPortal(
          <div className="chat-preview" role="status">
            <strong>{preview.author.name}</strong> {preview.text}
          </div>,
          document.body,
        )}
      <button
        ref={toggle}
        aria-expanded={open}
        className="chat-toggle"
        type="button"
        aria-label={title}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(!open);
        }}
      >
        <MessageCircle />
        {unread > 0 && <b aria-live="polite">{unread}</b>}
      </button>
      {open &&
        createPortal(
          <dialog
            open={table || undefined}
            className={table ? "chat-sheet table-history" : "chat-sheet"}
            ref={dialog}
            aria-label={title}
            onClose={() => setOpen(false)}
          >
            <div className="chat-heading">
              <h2>{title}</h2>
              <button
                type="button"
                aria-label={sr.close}
                onClick={() => {
                  if (table) {
                    setOpen(false);
                    toggle.current?.focus();
                  } else dialog.current?.close();
                }}
              >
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
                if (bottom.current) setBelow(false);
              }}
            >
              {!pending.length && !messages.length && <p>{t.empty}</p>}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={m.author.id === player ? "mine-message" : "their-message"}
                >
                  <strong>{m.author.id === player ? sr.youChat : m.author.name}</strong>{" "}
                  <time dateTime={m.sentAt}>{clock.format(new Date(m.sentAt))}</time>
                  {m.author.id === player && <CheckCheck size={14} aria-hidden="true" />}
                  <p dir="auto">{m.text}</p>
                </div>
              ))}
              {pending.map((item) => (
                <div key={item.clientId} aria-busy="true">
                  <strong>{sr.pending}</strong>
                  <p dir="auto">{item.text}</p>
                </div>
              ))}
            </div>
            {below && (
              <button
                type="button"
                className="newest"
                aria-label={t.latest}
                onClick={() => {
                  if (log.current) log.current.scrollTop = log.current.scrollHeight;
                  setBelow(false);
                }}
              >
                <ArrowDown />
              </button>
            )}
            {!table && field}
          </dialog>,
          table
            ? (composer?.parentElement?.querySelector(".rail") ?? document.body)
            : document.body,
        )}
    </>
  );
}
