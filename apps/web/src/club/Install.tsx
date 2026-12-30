import { CircleCheck, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { sr } from "../i18n/sr.ts";

const t = sr.club;
type InstallEvent = Event & { prompt(): Promise<unknown> };
const standalone = window.matchMedia("(display-mode: standalone)");
let installed = standalone.matches || ("standalone" in navigator && navigator.standalone === true);
let pending: InstallEvent | undefined;

// The browser may offer installation long before the profile opens.
window.addEventListener("beforeinstallprompt", (event) => {
  if (!("prompt" in event) || typeof event.prompt !== "function") return;
  event.preventDefault();
  pending = event as InstallEvent;
  installed = false;
});
window.addEventListener("appinstalled", () => {
  pending = undefined;
  installed = true;
});

function instructions() {
  if (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  )
    return t.installApple;
  return /Android/i.test(navigator.userAgent) ? t.installAndroid : t.installDesktop;
}

export function Install() {
  const [done, setDone] = useState(installed);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const update = () => {
      setDone(installed);
      setHelp(false);
    };
    window.addEventListener("appinstalled", update);
    window.addEventListener("beforeinstallprompt", update);
    return () => {
      window.removeEventListener("appinstalled", update);
      window.removeEventListener("beforeinstallprompt", update);
    };
  }, []);
  async function install() {
    const offer = pending;
    if (!offer) return setHelp(!help);
    pending = undefined;
    setHelp(false);
    setBusy(true);
    try {
      await offer.prompt();
    } catch {
      setHelp(true);
    } finally {
      setBusy(false);
    }
  }
  if (done)
    return (
      <p role="status" className="installed">
        <CircleCheck />
        {t.installed}
      </p>
    );
  return (
    <>
      <button type="button" className="install-app" disabled={busy} onClick={() => void install()}>
        <Download aria-hidden="true" />
        {t.install}
      </button>
      {help && <p role="status">{instructions()}</p>}
    </>
  );
}
