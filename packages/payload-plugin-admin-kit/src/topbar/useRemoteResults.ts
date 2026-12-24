"use client";

import { useEffect, useState } from "react";

import { SEARCH_QUERY } from "../constants";
import type { SearchResponse } from "../types";

const DEBOUNCE_MS = 200;

type Status = "idle" | "loading" | "error";

export const useRemoteResults = (endpoint: string, query: string) => {
  const [groups, setGroups] = useState<SearchResponse["groups"]>([]);
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    const q = query.trim();
    if (q.length < SEARCH_QUERY.min) {
      setGroups([]);
      setStatus("idle");
      return;
    }
    setStatus("loading");
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`${endpoint}?q=${encodeURIComponent(q)}`, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(String(response.status));
        }
        // The kit's own search endpoint answers with this shape.
        const body = (await response.json()) as SearchResponse;
        setGroups(body.groups);
        setStatus("idle");
      } catch {
        if (!controller.signal.aborted) {
          setGroups([]);
          setStatus("error");
        }
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [endpoint, query]);

  return { groups, status };
};
