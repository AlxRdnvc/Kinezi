import { useEffect, useState } from "react";

// Keep the final public play visible even if another seat advances first.
export function useFinish<T>(current: T, finished: boolean, showScores: () => void) {
  const [held, setHeld] = useState<{ value: T } | null>(null);
  const [seen, setSeen] = useState(false);
  if (finished && !seen) {
    setSeen(true);
    setHeld({ value: current });
  } else if (!finished && seen) setSeen(false);
  useEffect(() => {
    if (!held) return;
    const timer = window.setTimeout(() => setHeld(null), 5200);
    return () => window.clearTimeout(timer);
  }, [held]);
  useEffect(() => {
    if (finished && !held) showScores();
  }, [finished, held, showScores]);
  return held;
}
