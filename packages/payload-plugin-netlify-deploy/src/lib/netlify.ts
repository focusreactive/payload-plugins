import { GuardError, safeFetch } from "@focus-reactive/payload-plugin-guard";
import type { Payload } from "payload";

import {
  LOG_MAX_LINES,
  LOG_MAX_MS,
  LOG_QUIET_MS,
  LOG_SOCKET,
  NETLIFY_API,
  NETLIFY_HOST,
  REQUEST_TIMEOUT_MS,
} from "./constants.js";

export type NetlifySite = {
  id: string;
  name: string;
  url?: string;
  ssl_url?: string;
  admin_url?: string;
  build_settings?: { stop_builds?: boolean };
  published_deploy?: {
    id: string;
    created_at?: string;
    published_at?: string | null;
    locked?: boolean | null;
  } | null;
};

export type NetlifyDeploy = {
  id: string;
  site_id: string;
  state: string;
  context?: string;
  title?: string | null;
  error_message?: string | null;
  created_at: string;
  updated_at?: string;
  published_at?: string | null;
  deploy_time?: number | null;
  deploy_ssl_url?: string;
  links?: { permalink?: string };
};

export type LogLine = { at: string; text: string; level: "info" | "warn" | "error" };

// Build output is coloured for a terminal; the panel shows plain text. Built from the escape
// character's code, since a control character in a regex literal reads as a typo.
const ANSI = new RegExp(`${String.fromCodePoint(27)}\\[[0-9;]*m`, "gu");

const timeOf = (ts: unknown) => {
  const time = new Date(typeof ts === "string" || typeof ts === "number" ? ts : Date.now());
  return Number.isNaN(time.getTime()) ? new Date() : time;
};

const levelOf = (message: { level?: string }, text: string): LogLine["level"] => {
  const level = message.level?.toLowerCase();
  if (level === "error" || /(^|\s)(error|err!)\b|failed\b|non-zero exit/iu.test(text)) {
    return "error";
  }
  if (level === "warn" || level === "warning" || /\bwarn(ing)?\b/iu.test(text)) {
    return "warn";
  }
  return "info";
};

type SocketMessage = {
  ts?: string | number;
  log?: string;
  message?: string;
  level?: string;
  section?: string;
  type?: string;
};

// One read of a deploy's log: everything so far, and whether the build has ended. Short-lived by
// design — the panel asks again while the build runs, so no connection outlives a request.
const readLog = (token: string, siteId: string, deployId: string) =>
  new Promise<{ lines: LogLine[]; done: boolean }>((resolve, reject) => {
    const lines: LogLine[] = [];
    let done = false;
    let settled = false;
    const timers: { quiet?: ReturnType<typeof setTimeout>; cap?: ReturnType<typeof setTimeout> } =
      {};
    const socket = new WebSocket(LOG_SOCKET);

    const finish = (error?: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timers.quiet);
      clearTimeout(timers.cap);
      socket.close();
      if (error && lines.length === 0) {
        reject(error);
        return;
      }
      resolve({ lines, done });
    };
    timers.cap = setTimeout(() => finish(), LOG_MAX_MS);

    socket.addEventListener("open", () => {
      socket.send(JSON.stringify({ deploy_id: deployId, site_id: siteId, access_token: token }));
    });
    socket.addEventListener("message", (event) => {
      let message: SocketMessage;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (message.type === "error") {
        finish(new GuardError(502, "The build log is not available"));
        return;
      }
      const text = String(message.log ?? message.message ?? "")
        .replace(ANSI, "")
        .trimEnd();
      if (text) {
        lines.push({ at: timeOf(message.ts).toISOString(), text, level: levelOf(message, text) });
        if (lines.length > LOG_MAX_LINES) {
          lines.shift();
        }
      }
      if (message.type === "report" && message.section === "building") {
        done = true;
        finish();
        return;
      }
      clearTimeout(timers.quiet);
      timers.quiet = setTimeout(() => finish(), LOG_QUIET_MS);
    });
    socket.addEventListener("error", () =>
      finish(new GuardError(502, "The build log is not available"))
    );
    socket.addEventListener("close", () => finish());
  });

const path = (strings: TemplateStringsArray, ...ids: string[]) =>
  strings.reduce((url, part, index) => {
    const id = ids[index - 1];
    return `${url}${id === undefined ? "" : encodeURIComponent(id)}${part}`;
  });

const unavailable = (status: number) =>
  status === 404
    ? new GuardError(404, "Netlify has no such site or deploy")
    : new GuardError(502, "The request to Netlify failed");

export const netlifyClient = (token: string, logger: Payload["logger"]) => {
  const call = async <T>(route: string, init: RequestInit = {}): Promise<T> => {
    const res = await safeFetch(`${NETLIFY_API}${route}`, {
      ...init,
      allowedHosts: [NETLIFY_HOST],
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }).catch((error: unknown) => {
      logger.error({ err: error, msg: `netlify-deploy: ${route.split("?")[0]} failed` });
      throw unavailable(502);
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      logger.error({
        msg: `netlify-deploy: Netlify answered ${res.status} to ${route.split("?")[0]}`,
        body: body.slice(0, 500),
      });
      throw unavailable(res.status);
    }
    return (res.status === 204 ? null : await res.json()) as T;
  };

  return {
    /** A site by its id or any of its domains — Netlify takes either wherever it takes an id. */
    site: (site: string) => call<NetlifySite>(path`/sites/${site}`),
    deploys: (siteId: string, perPage: number) =>
      call<NetlifyDeploy[]>(
        `${path`/sites/${siteId}/deploys`}?production=true&per_page=${perPage}`
      ),
    deploy: (deployId: string) => call<NetlifyDeploy>(path`/deploys/${deployId}`),
    stopBuilds: (siteId: string, stop: boolean) =>
      call<NetlifySite>(path`/sites/${siteId}`, {
        method: "PATCH",
        body: JSON.stringify({ build_settings: { stop_builds: stop } }),
      }),
    build: (siteId: string, title: string) =>
      call<{ id: string; deploy_id: string }>(
        `${path`/sites/${siteId}/builds`}?title=${encodeURIComponent(title)}`,
        { method: "POST" }
      ),
    remove: (siteId: string, deployId: string) =>
      call<null>(path`/sites/${siteId}/deploys/${deployId}`, { method: "DELETE" }),
    cancel: (deployId: string) =>
      call<NetlifyDeploy>(path`/deploys/${deployId}/cancel`, { method: "POST" }),
    publish: (siteId: string, deployId: string) =>
      call<NetlifyDeploy>(path`/sites/${siteId}/deploys/${deployId}/restore`, { method: "POST" }),
    log: (siteId: string, deployId: string) => readLog(token, siteId, deployId),
  };
};

export type NetlifyClient = ReturnType<typeof netlifyClient>;
