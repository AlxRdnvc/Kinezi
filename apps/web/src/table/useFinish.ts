import { useEffect, useState } from "react";

// Keep the final public play visible even if another seat advances first.
export function useFinish<T>(current: T, finished: boolean, showScores: () => void) {
  const [held, setHeld] = useState<{ value: T; scoring: boolean } | null>(null);
  const [seen, setSeen] = useState(false);
  if (finished && !seen) {
    setSeen(true);
    setHeld({ value: current, scoring: false });
  } else if (!finished && seen) setSeen(false);
  useEffect(() => {
    if (!held) return;
    const timer = window.setTimeout(
      () => setHeld(held.scoring ? null : { ...held, scoring: true }),
      held.scoring ? 5000 : 5200,
    );
    return () => window.clearTimeout(timer);
  }, [held]);
  useEffect(() => {
    if (finished && held?.scoring) showScores();
  }, [finished, held, showScores]);
  return held;
}
