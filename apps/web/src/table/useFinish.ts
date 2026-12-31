import { useEffect, useState } from "react";

// Keep the final public play visible even if another seat advances first.
export function useFinish<T>(
  current: T,
  finished: boolean,
  final: boolean,
  showScores: () => void,
) {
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
      held.scoring && !final ? 5000 : 3000,
    );
    return () => window.clearTimeout(timer);
  }, [held, final]);
  useEffect(() => {
    if (!final && finished && held?.scoring) showScores();
  }, [finished, final, held, showScores]);
  return held;
}
