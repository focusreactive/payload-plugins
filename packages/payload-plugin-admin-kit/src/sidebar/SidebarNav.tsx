"use client";

import { useNav, usePreferences } from "@payloadcms/ui";
import { PREFERENCE_KEYS } from "payload/shared";
import {
  type Dispatch,
  type MouseEvent,
  type ReactNode,
  type SetStateAction,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { BrandGraphic, ResolvedSection, ResolvedSidebar } from "../types";
import { useKitText } from "../ui/KitText";
import { groupsOf, HOME, type LiveSidebar, withReading } from "./live";
import { Panel } from "./Panel";
import { Rail } from "./Rail";
import { useKeptScroll } from "./useKeptScroll";
import { useLiveSidebar, useRecordOpened } from "./useLiveSidebar";
import { useOpenedDocument, usePage, usePlace } from "./usePlace";
import "./Sidebar.css";

const WIDE = "(min-width: 1024px)";

const subscribeToWidth = (onChange: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

const isWide = () => window.matchMedia(WIDE).matches;

const unknownOnServer = () => null;

const HOME_ON_ARRIVAL = { keyboard: false, open: false };

// The nav remounts on every page, and a cached page still carries the preference from before the last toggle.
let lastChoice: { viewer: string; collapsed: boolean } | undefined;
let homeOnArrival = HOME_ON_ARRIVAL;

type View = { page: string; area: string; over: boolean; editing?: boolean };

// The area stays picked, so the panel keeps its links while it slides shut.
const withoutPanel = (view: View | undefined) => view && { ...view, over: false, editing: false };

type SidebarNavProps = {
  sidebar: Promise<ResolvedSidebar>;
  outline: ResolvedSection[];
  viewer: { key: string; name: string };
  endpoint: string;
  startCollapsed?: boolean;
  logo?: BrandGraphic;
  beforeLinks: ReactNode;
  afterLinks: ReactNode;
  settingsMenu: ReactNode[];
  logoutButton: ReactNode;
};

type FrameProps = Omit<SidebarNavProps, "sidebar" | "outline" | "endpoint"> & {
  picked: View | undefined;
  setPicked: Dispatch<SetStateAction<View | undefined>>;
  live: LiveSidebar;
  current?: ResolvedSidebar["current"];
  setPin?: (pin: string, pinned: boolean) => void;
};

const AREA_OPEN = '.admin-kit-sidebar__area[aria-expanded="true"]';
const FIRST_LINK = ".admin-kit-sidebar__list a";
const EDIT = ".admin-kit-sidebar__edit";

const Frame = ({
  picked,
  setPicked,
  live,
  current,
  setPin,
  viewer,
  startCollapsed = false,
  logo,
  beforeLinks,
  afterLinks,
  settingsMenu,
  logoutButton,
}: FrameProps) => {
  const { navOpen, navRef, setNavOpen, shouldAnimate } = useNav();
  const { setPreference } = usePreferences();
  const text = useKitText();
  const panelId = useId();
  const body = useRef<HTMLDivElement>(null);
  const areas = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const place = usePlace(live.sections, current);
  const { page, active, atHome } = place;
  const narrow = useSyncExternalStore(subscribeToWidth, isWide, unknownOnServer) === false;
  const [prefersCollapsed, setPrefersCollapsed] = useState(() =>
    lastChoice?.viewer === viewer.key ? lastChoice.collapsed : startCollapsed
  );

  const collapsed = prefersCollapsed && !narrow;
  const floating = collapsed || narrow;
  const view = picked?.page === page ? picked : undefined;
  const over = floating && view?.over === true;
  // Payload opens the menu by the stored preference first, and closes it on a small screen before it animates.
  const menuOpen = narrow && ((navOpen && shouldAnimate) || over);
  const panelOpen = !collapsed || over;

  const groups = groupsOf(live.sections);
  const currentGroup = groups.find((group) => group.entries.some((entry) => active.has(entry)));
  const area = view?.area ?? currentGroup?.id ?? HOME;
  const group = groups.find(({ id }) => id === area);
  const editing = panelOpen && view?.editing === true;

  useKeptScroll({
    rail: areas,
    list,
    panel: editing ? "pins" : area,
    current: page,
    ready: setPin !== undefined,
  });

  const focusSoon = (selector: string) =>
    requestAnimationFrame(() => body.current?.querySelector<HTMLElement>(selector)?.focus());

  const dismiss = () => {
    homeOnArrival = HOME_ON_ARRIVAL;
    setPicked(withoutPanel);
  };

  const follow = () => {
    dismiss();
    if (narrow) {
      setNavOpen(false);
    }
  };

  const toggle = () => {
    if (narrow) {
      setPicked(undefined);
      setNavOpen(false);
      return;
    }
    lastChoice = { viewer: viewer.key, collapsed: !prefersCollapsed };
    setPrefersCollapsed(!prefersCollapsed);
    dismiss();
    void setPreference(PREFERENCE_KEYS.NAV, { open: prefersCollapsed }, true);
  };

  const pick = (event: MouseEvent, next: string) => {
    if (collapsed && over && next === area) {
      dismiss();
      return;
    }
    setPicked({ page, area: next, over: floating });
    if (event.detail === 0) {
      focusSoon(FIRST_LINK);
    }
  };

  const goHome = (event: MouseEvent) => {
    if (!atHome) {
      homeOnArrival = { keyboard: event.detail === 0, open: floating };
      setPicked({ page, area: HOME, over: floating });
    } else if (!(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) {
      event.preventDefault();
      pick(event, HOME);
    }
  };

  const changePin = (pin: string, pinned: boolean) => {
    setPin?.(pin, pinned);
    if (area === HOME && !editing && !pinned) {
      focusSoon(EDIT);
    }
  };

  const edit = (next: boolean) => {
    setPicked({ page, area: HOME, over: floating, editing: next });
    focusSoon(EDIT);
  };

  useEffect(() => {
    if (homeOnArrival.open && homeOnArrival.keyboard) {
      body.current?.querySelector<HTMLElement>(FIRST_LINK)?.focus();
    }
    homeOnArrival = HOME_ON_ARRIVAL;
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }
    const opener = document.activeElement;
    if (!body.current?.contains(opener)) {
      body.current?.querySelector<HTMLElement>("button")?.focus();
    }
    return () => {
      if (opener instanceof HTMLElement) {
        opener.focus();
      }
    };
  }, [menuOpen]);

  const peeking = collapsed && over;
  const dismissible = menuOpen || (panelOpen && view !== undefined);
  useEffect(() => {
    if (!dismissible) {
      return undefined;
    }
    const holds = (target: EventTarget | null) => body.current?.contains(target as Node) === true;
    const close = () => {
      homeOnArrival = HOME_ON_ARRIVAL;
      setPicked(peeking ? withoutPanel : undefined);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !(holds(event.target) || event.target === document.body)) {
        return;
      }
      if (menuOpen) {
        setNavOpen(false);
      } else {
        body.current?.querySelector<HTMLElement>(AREA_OPEN)?.focus();
      }
      close();
    };
    const onOutside = (event: Event) => {
      if (peeking && !holds(event.target)) {
        close();
      }
    };
    const onFocus = (event: FocusEvent) => {
      const inPopup = (event.target as Element).closest("[data-popup-id]") !== null;
      if (menuOpen && !inPopup && !holds(event.target)) {
        setNavOpen(false);
        close();
      }
      onOutside(event);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onFocus);
    };
  }, [dismissible, menuOpen, peeking, setNavOpen]);

  return (
    <aside
      className="admin-kit-sidebar"
      data-collapsed={collapsed ? "" : undefined}
      data-open={menuOpen ? "" : undefined}
      inert={narrow && !menuOpen ? true : undefined}
      ref={navRef}
    >
      <div aria-hidden="true" className="admin-kit-sidebar__backdrop" onClick={follow} />
      <div
        className="admin-kit-sidebar__body"
        data-panel={panelOpen ? (peeking ? "over" : "open") : "closed"}
        ref={body}
      >
        <Rail
          areasRef={areas}
          collapsed={collapsed}
          countsShownFor={panelOpen && !editing ? area : undefined}
          logoutButton={logoutButton}
          narrow={narrow}
          onFollow={follow}
          onHome={goHome}
          onPick={pick}
          onToggle={toggle}
          panelId={panelId}
          place={place}
          sections={live.sections}
          settingsMenu={settingsMenu}
          shown={panelOpen ? area : undefined}
          viewerName={viewer.name}
        />
        <nav
          aria-label={text("navLinks")}
          className="admin-kit-sidebar__panel"
          id={panelId}
          inert={!panelOpen}
        >
          <Panel
            afterLinks={afterLinks}
            beforeLinks={beforeLinks}
            editing={editing}
            group={group}
            listRef={list}
            live={live}
            logo={logo}
            onEdit={edit}
            onFollow={follow}
            place={place}
            setPin={changePin}
          />
        </nav>
      </div>
    </aside>
  );
};

const LiveNav = ({
  sidebar,
  endpoint,
  ...frame
}: Omit<SidebarNavProps, "outline"> & Pick<FrameProps, "picked" | "setPicked">) => {
  const source = { viewer: frame.viewer.key, endpoint };
  const { live, current, setPin } = useLiveSidebar({ ...source, sidebar });
  useRecordOpened({ ...source, live, opened: useOpenedDocument() });
  return <Frame {...frame} current={current} live={live} setPin={setPin} />;
};

export const SidebarNav = ({ outline, ...props }: SidebarNavProps) => {
  const { sidebar: _sidebar, endpoint: _endpoint, ...frame } = props;
  const waiting = withReading(undefined, { readAt: 0, sections: outline });
  const { setNavOpen } = useNav();
  const { page, atHome } = usePage();
  const [picked, setPicked] = useState<View | undefined>(() =>
    homeOnArrival.open && atHome ? { page, area: HOME, over: true } : undefined
  );

  useEffect(() => {
    if (!isWide()) {
      setNavOpen(false);
    }
  }, [setNavOpen]);

  const view = { picked, setPicked };
  return (
    <Suspense fallback={<Frame {...frame} {...view} live={waiting} />}>
      <LiveNav {...props} {...view} />
    </Suspense>
  );
};
