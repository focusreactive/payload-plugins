"use client";

import { useSyncExternalStore } from "react";

const MINUTE_MS = 60_000;

const subscribers = new Set<() => void>();
let minuteTick: ReturnType<typeof setInterval> | undefined;

const notifySubscribers = () => {
  for (const notify of subscribers) notify();
};

const subscribeToMinuteTick = (notify: () => void) => {
  subscribers.add(notify);
  minuteTick ??= setInterval(notifySubscribers, MINUTE_MS);

  return () => {
    subscribers.delete(notify);
    if (subscribers.size > 0) return;
    clearInterval(minuteTick);
    minuteTick = undefined;
  };
};

const startOfCurrentMinute = () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;

const unknownOnServer = () => null;

export function useCurrentMinute(): number | null {
  return useSyncExternalStore(subscribeToMinuteTick, startOfCurrentMinute, unknownOnServer);
}
