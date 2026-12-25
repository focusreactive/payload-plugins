"use client";

import { useConfig } from "@payloadcms/ui";
import { usePathname, useSearchParams } from "next/navigation.js";
import { formatAdminURL } from "payload/shared";

import type { ResolvedSection, ResolvedSidebar } from "../types";
import { activeEntries, openPreset } from "./active";
import { entriesOf } from "./live";

export type Opened = { collection: string; id: string };

const trimmed = (path: string) => path.replace(/\/+$/u, "");

const NOT_A_DOCUMENT = new Set(["create", "trash"]);

export const useOpenedDocument = (): Opened | undefined => {
  const pathname = usePathname();
  const { config } = useConfig();
  const home = trimmed(formatAdminURL({ adminRoute: config.routes.admin, path: "" }));
  const [, collection, id] =
    /^\/collections\/([^/]+)\/([^/]+)/u.exec(pathname.slice(home.length)) ?? [];
  return collection && id && !NOT_A_DOCUMENT.has(id)
    ? { collection, id: decodeURIComponent(id) }
    : undefined;
};

export const usePage = () => {
  const pathname = usePathname();
  const urlPreset = useSearchParams()?.get("preset") ?? "";
  const { config } = useConfig();
  const home = formatAdminURL({ adminRoute: config.routes.admin, path: "" });
  return {
    page: `${pathname}?${urlPreset}`,
    pathname,
    urlPreset,
    home,
    atHome: trimmed(pathname) === trimmed(home),
  };
};

export const usePlace = (sections: ResolvedSection[], current: ResolvedSidebar["current"]) => {
  const { urlPreset, ...page } = usePage();
  const {
    config: { admin, folders, routes },
  } = useConfig();
  const href = (path: `/${string}`) => formatAdminURL({ adminRoute: routes.admin, path });
  const preset = openPreset(current, page.pathname, urlPreset);

  return {
    ...page,
    preset,
    active: activeEntries(entriesOf(sections), page.pathname, preset),
    account: href(admin.routes.account),
    logout: href(admin.routes.logout),
    folders: folders && folders.browseByFolder ? href(admin.routes.browseByFolder) : undefined,
  };
};

export type Place = ReturnType<typeof usePlace>;
