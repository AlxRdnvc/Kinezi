import { useEffect, useState } from "react";
import { STRONGEST_MS } from "@kinezi/protocol";
import type { PlayerView } from "./view.ts";

// Repeated presence updates must not restart the same pause.
export function useStrongest(view?: PlayerView) {
  const key = view?.strongest ? `${view.deal}:${view.strongest.join(",")}` : null;
  const [elapsed, setElapsed] = useState<string | null>(null);
  useEffect(() => {
    if (!key) {
      setElapsed(null);
      return;
    }
    const timer = window.setTimeout(() => setElapsed(key), STRONGEST_MS);
    return () => window.clearTimeout(timer);
  }, [key]);
  return key !== null && key !== elapsed;
}
