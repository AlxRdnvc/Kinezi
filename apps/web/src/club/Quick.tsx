import { type Shortcuts, shortcuts } from "@kinezi/protocol/identity";
import { ChevronRight, MessageCircleMore } from "lucide-react";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { sr } from "../i18n/sr.ts";
import { Dialog } from "../table/Dialogs.tsx";
import { initials } from "./initials.ts";

const path = "/api/v1/shortcuts";
function useSettings() {
  const [settings, set] = useState<Shortcuts | null>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const response = await fetch(path, { signal: abort.signal, cache: "no-store" });
        if (!response.ok) throw Error();
        set(shortcuts.nullable().parse((await response.json()).data));
      } catch {
        if (!abort.signal.aborted) fail(true);
      }
    }
    void load();
    return () => abort.abort();
  }, []);
  return { settings, failed };
}
const fields = [0, 1, 2] as const;
function Editor({ close }: { close: () => void }) {
  const { settings, failed } = useSettings();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(form: FormData) {
    const messages = fields.map((i) => String(form.get(String(i)) ?? "").trim());
    const enabled = form.has("enabled");
    const parsed = shortcuts
      .nullable()
      .safeParse(!enabled && messages.every((m) => !m) ? null : { enabled, messages });
    if (!parsed.success) return setError(sr.quickError);
    setBusy(true);
    try {
      const response = await fetch(path, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!response.ok) throw Error();
      close();
    } catch {
      setBusy(false);
      setError(sr.club.unavailable);
    }
  }
  return (
    <Dialog title={sr.shortcuts} close={close}>
      {failed ? (
        <p role="alert">{sr.club.unavailable}</p>
      ) : settings === undefined ? (
        <p>{sr.club.loading}</p>
      ) : (
        <form
          className="phrase-editor"
          onSubmit={(e) => {
            e.preventDefault();
            void save(new FormData(e.currentTarget));
          }}
        >
          <p>{sr.quickHint}</p>
          {fields.map((i) => (
            <Phrase key={i} index={i} initial={settings?.messages[i] ?? ""} />
          ))}
          <label>
            <input type="checkbox" name="enabled" defaultChecked={settings?.enabled ?? true} />
            {sr.activate}
          </label>
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy}>
            {sr.saveQuick}
          </button>
        </form>
      )}
    </Dialog>
  );
}
function Phrase({ index, initial }: { index: number; initial: string }) {
  const [text, set] = useState(initial);
  const name = `${sr.phrase} ${index + 1}`;
  return (
    <label>
      <b>{initials(text) || index + 1}</b>
      <input
        aria-label={name}
        name={String(index)}
        maxLength={40}
        placeholder={name}
        value={text}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function ShortcutSettings() {
  const [open, set] = useState(false);
  return (
    <>
      <button className="history-button" type="button" onClick={() => set(true)}>
        <MessageCircleMore />
        {sr.shortcuts}
        <ChevronRight />
      </button>
      {open && createPortal(<Editor close={() => set(false)} />, document.body)}
    </>
  );
}

type Bubble = { author: string; text: string; own: boolean };
type Channel = {
  messages?: string[] | undefined;
  send: RefObject<((text: string) => void) | null>;
  show: (value: Bubble) => void;
  bubble: Bubble | null;
};
export const QuickContext = createContext<Channel | null>(null);
export function QuickTable({ children, practice }: { children: ReactNode; practice?: string }) {
  const { settings } = useSettings();
  const [bubble, show] = useState<Bubble | null>(null);
  const send = useRef<Channel["send"]["current"]>(
    practice ? (text) => show({ author: practice, text, own: true }) : null,
  );
  useEffect(() => {
    if (!bubble) return;
    const timer = setTimeout(() => show(null), 3000);
    return () => clearTimeout(timer);
  }, [bubble]);
  return (
    <QuickContext.Provider
      value={{ send, show, bubble, messages: settings?.enabled ? settings.messages : undefined }}
    >
      {children}
    </QuickContext.Provider>
  );
}
export function ShortcutsBar({ fallback, disabled }: { fallback: ReactNode; disabled: boolean }) {
  const channel = useContext(QuickContext);
  if (!channel?.messages) return fallback;
  return (
    <div className="phrases">
      {channel.messages.map((text, i) => (
        <button
          type="button"
          disabled={disabled}
          key={String(i) + text}
          title={text}
          aria-label={text}
          data-sent={channel.bubble?.own && channel.bubble.text === text}
          onClick={() => channel.send.current?.(text)}
        >
          {initials(text)}
        </button>
      ))}
    </div>
  );
}
export function Speech({ name }: { name: string }) {
  const bubble = useContext(QuickContext)?.bubble;
  return bubble?.author === name ? (
    <span className="speech" role="status">
      {bubble.text}
    </span>
  ) : null;
}
