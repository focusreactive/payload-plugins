"use client";

import { useEffect, useRef } from "react";

import { type FollowingSession, startSessionToggle } from "../sessionOverlay";

import { useIsomorphicLayoutEffect } from "./useIsomorphicLayoutEffect";
import { useVisualEditing } from "./VisualEditingProvider";

export function VisualEditingToggle(): null {
  const session = useVisualEditing();
  const { setMode } = session;
  const latest = useRef(session);
  const toggle = useRef<FollowingSession | null>(null);

  useIsomorphicLayoutEffect(() => {
    latest.current = session;
  });

  useEffect(() => {
    const started = startSessionToggle(document, () => latest.current, setMode);
    toggle.current = started;
    return () => {
      toggle.current = null;
      started.dispose();
    };
  }, [setMode]);

  useEffect(() => {
    toggle.current?.sync();
  }, [session]);

  return null;
}
