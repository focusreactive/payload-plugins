"use client";

import { type RefObject, useLayoutEffect, useRef } from "react";

import { NAMESPACE } from "../constants";

const SCROLL_KEY = `${NAMESPACE}:nav-scroll`;

type Kept = { rail: number; list: number; panel: string };

const readKept = (): Partial<Kept> => {
  try {
    return JSON.parse(sessionStorage.getItem(SCROLL_KEY) ?? "{}") as Partial<Kept>;
  } catch {
    return {};
  }
};

const keep = (kept: Kept) => {
  try {
    sessionStorage.setItem(SCROLL_KEY, JSON.stringify(kept));
  } catch {
    // Blocked storage: the sidebar starts at the top on each page.
  }
};

export const useKeptScroll = ({
  rail,
  list,
  panel,
  current,
  ready,
}: {
  rail: RefObject<HTMLElement | null>;
  list: RefObject<HTMLElement | null>;
  panel: string;
  current: string;
  ready: boolean;
}) => {
  const shown = useRef<string>(undefined);

  useLayoutEffect(() => {
    const [areas, links] = [rail.current, list.current];
    if (!(ready && areas && links)) {
      return undefined;
    }

    if (shown.current === undefined) {
      const kept = readKept();
      areas.scrollTop = kept.rail ?? 0;
      links.scrollTop = kept.panel === panel ? (kept.list ?? 0) : 0;
    } else if (shown.current !== panel) {
      links.scrollTop = 0;
    }
    shown.current = panel;

    const save = () => keep({ rail: areas.scrollTop, list: links.scrollTop, panel });
    save();
    areas.addEventListener("scroll", save, { passive: true });
    links.addEventListener("scroll", save, { passive: true });
    return () => {
      areas.removeEventListener("scroll", save);
      links.removeEventListener("scroll", save);
    };
  }, [rail, list, panel, ready]);

  useLayoutEffect(() => {
    rail.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [rail, current]);
};
