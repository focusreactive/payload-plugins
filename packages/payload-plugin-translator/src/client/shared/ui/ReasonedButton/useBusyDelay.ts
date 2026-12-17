import { useEffect, useState } from "react";

const SPINNER_DELAY_MS = 300;

export function useBusyDelay(busy: boolean) {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setElapsed(true), SPINNER_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setElapsed(false);
    };
  }, [busy]);
  return busy && elapsed;
}
