import { type ChatMessage, chatLog, chatMessage } from "@kinezi/protocol/lobby";
import {
  ArrowDown,
  CheckCheck,
  MessageCircle,
  MessageCircleMore,
  Send,
  Smile,
  X,
} from "lucide-react";
import {
  memo,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { Socket } from "socket.io-client";
import { Brocade } from "../design/Brocade.tsx";
import { sr } from "../i18n/sr.ts";
import { QuickContext } from "./Quick.tsx";
import { mergeTableChat } from "./tableChat.ts";
import "./chat.css";

type Outgoing = { quick?: true; clientId: string; text: string };
const t = sr.chat;
const clock = new Intl.DateTimeFormat("sr-Latn-RS", { hour: "2-digit", minute: "2-digit" });
const linger = 10_000;

// Keep long conversations out of the render path for typing and playing cards.
const MessageHistory = memo(function MessageHistory({
  messages,
  player,
}: {
  messages: ChatMessage[];
  player: string | undefined;
}) {
  return messages.map((m) => (
    <div key={m.id} className={m.author.id === player ? "mine-message" : "their-message"}>
      <strong>{m.author.id === player ? sr.youChat : m.author.name}</strong>{" "}
      <time dateTime={m.sentAt}>{clock.format(new Date(m.sentAt))}</time>
      {m.author.id === player && <CheckCheck size={14} aria-hidden="true" />}
      <p dir="auto">{m.text}</p>
    </div>
  ));
});

function FeltMessages({
  messages,
  player,
  show,
}: {
  messages: ChatMessage[];
  player: string | undefined;
  show: () => void;
}) {
  const lines = useRef<HTMLSpanElement>(null);
  const newest = messages.at(-1)?.id;
  useLayoutEffect(() => {
    const el = lines.current;
    if (!el || !newest) return;
    const reveal = () => {
      el.scrollTop =
        el.scrollHeight - Math.max(el.clientHeight, el.lastElementChild?.clientHeight ?? 0);
    };
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(el);
    return () => resize.disconnect();
  }, [newest]);
  const others = [...new Set(messages.map((m) => m.author.id))]
    .filter((id) => id !== player)
    .sort();
  return (
    <button
      className="felt-chat"
      type="button"
      aria-label={t.history}
      aria-haspopup="dialog"
      onClick={show}
    >
      <span ref={lines} className="felt-lines" aria-live="polite" aria-relevant="additions">
        {messages.map(({ id, author, text }) => (
          <span className="felt-line" key={id}>
            <strong
              data-author={
                author.id === player ? "self" : author.id === others[0] ? "first" : "second"
              }
            >
              {author.name}
            </strong>
            <bdi dir="auto">{text}</bdi>
          </span>
        ))}
      </span>
      <MessageCircleMore aria-hidden="true" />
    </button>
  );
}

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
  const channel = useContext(QuickContext);
  const show = channel?.show;
  const sender = channel?.send;
  const title = table ? t.table : t.lobby;
  const dialog = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const marker = crypto.randomUUID();
    history.pushState({ ...history.state, chat: marker }, "");
    const close = () => setOpen(false);
    window.addEventListener("popstate", close);
    return () => {
      window.removeEventListener("popstate", close);
      if (history.state?.chat === marker) history.back();
    };
  }, [open]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [preview, setPreview] = useState<ChatMessage | null>(null);
  const [{ until, count }, setBurst] = useState({ until: 0, count: 0 });
  const [unread, setUnread] = useState(0);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<Outgoing[]>([]);
  const [quick, setQuick] = useState(false);
  const [below, setBelow] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const last = messages.at(-1)?.id;
  const readKey = !table && player ? `kinezi:read:lobby:${player}` : null;
  const read = useRef<string | null>(null);
  useEffect(() => {
    if (!readKey || !last) return;
    function update() {
      if (!readKey || !last) return;
      const visible = open && !document.hidden;
      if (visible) read.current = last;
      try {
        if (visible) localStorage.setItem(readKey, last);
        else read.current = localStorage.getItem(readKey) ?? read.current;
      } catch {
        /* Keep the cursor in memory when storage is blocked. */
      }
      const start = messages.findIndex((m) => m.id === read.current) + 1;
      setUnread(messages.slice(start).filter((m) => m.author.id !== player).length);
    }
    update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("storage", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("storage", update);
    };
  }, [last, messages, open, player, readKey]);
  const rail = table ? composer?.parentElement?.querySelector(".rail") : null;
  const felt = rail?.querySelector(".felt");
  // Move only the composer when the software keyboard covers the table.
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      if (viewport.scale !== 1) return;
      const sheet = dialog.current;
      if (sheet) {
        sheet.style.height = `${viewport.height}px`;
        sheet.style.top = `${viewport.offsetTop}px`;
        if (log.current && bottom.current) log.current.scrollTop = log.current.scrollHeight;
      }
      if (composer) {
        const overlap =
          document.activeElement === input.current && !open
            ? Math.max(
                0,
                composer.getBoundingClientRect().bottom - viewport.offsetTop - viewport.height,
              )
            : 0;
        composer.style.setProperty("--keyboard", `${overlap}px`);
      }
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    composer?.addEventListener("focusin", update);
    composer?.addEventListener("focusout", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      composer?.removeEventListener("focusin", update);
      composer?.removeEventListener("focusout", update);
      composer?.style.removeProperty("--keyboard");
    };
  }, [composer, open]);
  useEffect(() => {
    if (!quick) return;
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && !input.current?.form?.contains(event.target))
        setQuick(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [quick]);
  const [failed, setFailed] = useState<Outgoing[]>([]);
  const bottom = useRef(true);
  useEffect(() => {
    const client = socket.current;
    if (!connected || !client) return;
    let disposed = false;
    const receive = (raw: unknown) => {
      const result = chatMessage.safeParse(raw);
      if (!result.success) return;
      setMessages((old) => {
        const next = [...old, result.data];
        return table ? next : next.slice(-50);
      });
      if (table && result.data.quick)
        show?.({
          author: result.data.author.name,
          text: result.data.text,
          own: result.data.author.id === player,
        });
      if (table && !result.data.quick) {
        const now = Date.now();
        setBurst((old) => ({
          until: now + linger,
          count: old.until > now ? Math.min(3, old.count + 1) : 1,
        }));
      }
      if (result.data.author.id === player) return;
      if (dialog.current?.open && !bottom.current) setBelow(true);
      if (!dialog.current?.open) {
        if (!table) setPreview(result.data);
        if (table) setUnread((n) => Math.min(n + 1, 50));
      }
    };
    client.on("chat:message", receive);
    client.timeout(5000).emit("chat:sync", (error: unknown, raw: unknown) => {
      if (disposed || error) return;
      const data = chatLog.safeParse(raw);
      if (!data.success) return;
      setMessages((old) => (table ? mergeTableChat(old, data.data) : data.data));
      const normal = data.data.filter((m) => !m.quick);
      const latest = normal.at(-1);
      if (table && latest) {
        const end = Math.min(Date.now(), Date.parse(latest.sentAt)) + linger;
        let length = 1;
        const recent = normal.slice(-3).reverse();
        for (const [i, m] of recent.entries()) {
          const previous = recent[i + 1];
          if (!previous || Date.parse(m.sentAt) - Date.parse(previous.sentAt) >= linger) break;
          length++;
        }
        if (end > Date.now())
          setBurst((old) => (old.until >= end ? old : { until: end, count: length }));
      }
    });
    return () => {
      disposed = true;
      client.off("chat:message", receive);
    };
  }, [socket, connected, player, table, show]);
  useEffect(() => {
    if (!until) return;
    let timer = 0;
    const check = () => {
      clearTimeout(timer);
      const remaining = until - Date.now();
      if (remaining <= 0) setBurst((old) => (old.until === until ? { until: 0, count: 0 } : old));
      else timer = window.setTimeout(check, remaining);
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, [until]);
  useEffect(() => {
    if (!preview) return;
    const timer = window.setTimeout(() => setPreview(null), 5500);
    return () => window.clearTimeout(timer);
  }, [preview]);
  useLayoutEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    if (!table) setPreview(null);
    setUnread(0);
    setBelow(false);
    setQuick(false);
    bottom.current = true;
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, table]);

  useLayoutEffect(() => {
    if ((last || pending.length) && bottom.current && log.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [last, pending]);
  async function submit(value = draft, retry?: Outgoing) {
    const client = socket.current;
    const text = value.trim();
    if (!client?.connected || !text) return;
    if (table && !open) input.current?.blur();
    const entry = retry ??
      failed.find((item) => item.text === text) ?? { clientId: crypto.randomUUID(), text };
    bottom.current = true;
    setBelow(false);
    setPending((items) => [...items, entry]);
    setQuick(false);
    if (!entry.quick && value === draft) setDraft("");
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
  useLayoutEffect(() => {
    if (!sender) return;
    sender.current = (text) =>
      void submit(text, { text, quick: true, clientId: crypto.randomUUID() });
    return () => {
      sender.current = null;
    };
  });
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
      <input
        ref={input}
        onFocus={() => setQuick(false)}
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
      {composer && !open && createPortal(field, composer)}
      {felt &&
        until > 0 &&
        messages.length > 0 &&
        !open &&
        createPortal(
          <FeltMessages
            messages={messages.filter((m) => !m.quick).slice(-count)}
            player={player}
            show={() => setOpen(true)}
          />,
          felt,
        )}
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
        {!table && t.tab}
        {unread > 0 && <b aria-live="polite">{unread}</b>}
      </button>
      {open &&
        createPortal(
          <dialog
            className={table ? "chat-sheet table-history" : "chat-sheet"}
            ref={dialog}
            aria-label={title}
            onClose={() => setOpen(false)}
          >
            <Brocade />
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
                if (bottom.current) setBelow(false);
              }}
            >
              {!pending.length && !messages.length && <p>{t.empty}</p>}
              <MessageHistory messages={messages} player={player} />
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
            {field}
          </dialog>,
          document.body,
        )}
    </>
  );
}
