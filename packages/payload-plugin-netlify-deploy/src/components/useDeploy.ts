"use client";

import { toast, useConfig } from "@payloadcms/ui";
import { useCallback, useEffect, useState } from "react";

import { PLUGIN_NAME } from "../lib/constants.js";
import type { DeployCapabilities, DeployLog, DeployStatus } from "../types.js";
import type { DeployView } from "./DeployPanel.js";

export type DeployAction = "build" | "discard" | "publish";

// Often while something runs, rarely while nothing does — and only while the tab is in view.
const POLL_ACTIVE_MS = 3000;
const POLL_OPEN_MS = 15_000;
const POLL_IDLE_MS = 60_000;
const LOG_PAUSE_MS = 2500;
// A build Netlify accepted can take a moment to show in its deploy list.
const STARTING_MS = 20_000;

export const showsBuildLog = (stage: DeployView, can: DeployCapabilities | null) =>
  Boolean(can?.viewLog) && (stage === "queued" || stage === "building" || stage === "failed");

export const failureMessage = (status: number | undefined, error: string | undefined) =>
  status === 403
    ? "You don't have permission to do this."
    : (error ?? "The request to Netlify failed.");

type Args = {
  collection: string | null;
  id: number | string | null;
  open: boolean;
  /** Changes whenever the document is saved, so the list of unpublished changes follows at once. */
  refreshKey: string;
};

export const useDeploy = ({ collection, id, open, refreshKey }: Args) => {
  const {
    config: {
      serverURL,
      routes: { api },
    },
  } = useConfig();
  const base = `${serverURL || ""}${api}/${PLUGIN_NAME}`;
  const target = collection && id !== null ? { collection, id: String(id) } : null;
  const query = target ? new URLSearchParams(target).toString() : "";
  const withQuery = (path: string, extra = "") =>
    `${base}${path}?${[query, extra].filter(Boolean).join("&")}`;

  const [can, setCan] = useState<DeployCapabilities | null>(null);
  const [status, setStatus] = useState<DeployStatus | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<DeployLog | null>(null);
  const [pending, setPending] = useState<DeployAction | null>(null);

  useEffect(() => {
    let alive = true;
    const lookUp = async () => {
      const res = await fetch(`${base}/capabilities`, { credentials: "include" }).catch(() => null);
      const body: DeployCapabilities | null = res?.ok ? await res.json().catch(() => null) : null;
      if (alive) {
        setCan(body);
        setMissing(!body?.viewStatus);
      }
    };
    lookUp();
    return () => {
      alive = false;
    };
  }, [base]);

  const load = useCallback(async () => {
    if (!can?.viewStatus) {
      return;
    }
    const res = await fetch(withQuery("/status"), { credentials: "include" }).catch(() => null);
    if (!res) {
      setError("The CMS did not answer.");
      return;
    }
    if (res.status === 404) {
      setMissing(true);
      setStatus(null);
      return;
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      setError(body?.error ?? `Netlify status failed (${res.status}).`);
      return;
    }
    setMissing(false);
    setError(null);
    setStatus(body);
  }, [base, query, can]);

  const phase = status?.phase;
  const active = phase === "queued" || phase === "building" || pending !== null;

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  useEffect(() => {
    if (missing) {
      return;
    }
    const every = active ? POLL_ACTIVE_MS : open ? POLL_OPEN_MS : POLL_IDLE_MS;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        load();
      }
    }, every);
    return () => clearInterval(timer);
  }, [load, active, open, missing]);

  useEffect(() => {
    if (pending === "build" && (phase === "queued" || phase === "building")) {
      setPending(null);
    }
  }, [pending, phase]);

  const deployId = status?.current?.id ?? null;
  const wantLog = open && deployId !== null && phase !== undefined && showsBuildLog(phase, can);

  useEffect(() => {
    setLog(null);
  }, [deployId]);

  // One read at a time: a read waits for the log to go quiet, so the next is scheduled after it ends.
  useEffect(() => {
    if (!wantLog || !deployId) {
      return;
    }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      const res = await fetch(withQuery("/log", `deploy=${encodeURIComponent(deployId)}`), {
        credentials: "include",
      }).catch(() => null);
      const body: DeployLog | null = res?.ok ? await res.json().catch(() => null) : null;
      if (!alive) {
        return;
      }
      if (body) {
        setLog(body);
      }
      if (phase !== "failed" && !body?.done) {
        timer = setTimeout(read, LOG_PAUSE_MS);
      }
    };
    read();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [wantLog, deployId, phase, base, query]);

  const act = useCallback(
    async (action: DeployAction, body: Record<string, string> = {}) => {
      setPending(action);
      const res = await fetch(`${base}/${action}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...target, ...body }),
      }).catch(() => null);
      const result = res ? await res.json().catch(() => null) : null;
      if (!res?.ok) {
        setPending(null);
        toast.error(failureMessage(res?.status, result?.error));
        await load();
        return;
      }
      await load();
      if (action === "build") {
        setTimeout(
          () => setPending((current) => (current === "build" ? null : current)),
          STARTING_MS
        );
      } else {
        setPending(null);
      }
    },
    [base, query, load]
  );

  return {
    can,
    status,
    missing,
    error,
    log,
    pending,
    build: () => act("build"),
    discard: (deploy: string) => act("discard", { deployId: deploy }),
    publish: (deploy: string) => act("publish", { deployId: deploy }),
  };
};
