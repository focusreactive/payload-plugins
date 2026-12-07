"use client";

import { useCallback } from "react";
import { useConfig } from "@payloadcms/ui";
import { formatAdminURL } from "payload/shared";
import { GUARD_NAME } from "../constants";
import type { Response } from "../types";
import { getDefaultErrorMessage } from "../utils/error/getDefaultErrorMessage";

const errorOf = (body: unknown, res: globalThis.Response) =>
  typeof body === "object" &&
  body !== null &&
  typeof (body as { error?: unknown }).error === "string"
    ? (body as { error: string }).error
    : res.statusText || `Request failed with ${res.status}`;

export function useCommentsRequest() {
  const {
    config: {
      routes: { api: apiRoute },
    },
  } = useConfig();

  return useCallback(
    async <TArgs, TData>(path: `/${string}`, args?: TArgs): Promise<Response<TData>> => {
      try {
        const res = await fetch(formatAdminURL({ apiRoute, path: `/${GUARD_NAME}${path}` }), {
          method: args === undefined ? "GET" : "POST",
          credentials: "include",
          headers: args === undefined ? undefined : { "Content-Type": "application/json" },
          body: args === undefined ? undefined : JSON.stringify(args),
        });
        const body: unknown = await res.json().catch(() => null);

        return res.ok
          ? { success: true, data: body as TData }
          : { success: false, error: errorOf(body, res) };
      } catch (err) {
        return { success: false, error: getDefaultErrorMessage(err) };
      }
    },
    [apiRoute]
  );
}
