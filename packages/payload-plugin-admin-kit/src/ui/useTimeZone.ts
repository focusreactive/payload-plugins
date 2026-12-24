"use client";

import { useSyncExternalStore } from "react";

const neverChanges = () => () => undefined;

const viewerTimeZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

const unknownOnServer = () => null;

export const useTimeZone = (): string | null =>
  useSyncExternalStore(neverChanges, viewerTimeZone, unknownOnServer);
