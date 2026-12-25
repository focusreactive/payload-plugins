"use client";

import { useEffect, useState } from "react";

import { SEARCH_QUERY } from "../constants";
import type { SearchGroup, SearchResponse } from "../types";

const DEBOUNCE_MS = 200;
const NONE: SearchGroup[] = [];

type Answer = { url: string; groups: SearchGroup[]; failed: boolean };

const read = async (url: string, signal: AbortSignal): Promise<Answer> => {
  const response = await fetch(url, { credentials: "include", signal });
  if (!response.ok) {
    return { url, groups: NONE, failed: true };
  }
  // The kit's own search endpoint answers with this shape.
  const { groups } = (await response.json()) as SearchResponse;
  return { url, groups, failed: false };
};

export const useRemoteResults = ({
  endpoint,
  query,
  locale,
}: {
  endpoint: string;
  query: string;
  locale: string | undefined;
}): { groups: SearchGroup[]; status: "idle" | "loading" | "error" } => {
  const [answer, setAnswer] = useState<Answer>();

  const q = query.trim();
  const params = new URLSearchParams({ q, ...(locale ? { locale } : {}) });
  const url = q.length < SEARCH_QUERY.min ? undefined : `${endpoint}?${params}`;

  useEffect(() => {
    if (!url) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const next = await read(url, controller.signal).catch(() => ({
        url,
        groups: NONE,
        failed: true,
      }));
      if (!controller.signal.aborted) {
        setAnswer(next);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url]);

  if (!url) {
    return { groups: NONE, status: "idle" };
  }
  if (answer?.url !== url) {
    return { groups: answer?.groups ?? NONE, status: "loading" };
  }
  return { groups: answer.groups, status: answer.failed ? "error" : "idle" };
};
