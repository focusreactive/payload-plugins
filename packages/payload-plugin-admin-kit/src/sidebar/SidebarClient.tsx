"use client";

import { ChevronIcon, useConfig, useNav, usePreferences, useTranslation } from "@payloadcms/ui";
import { usePathname, useSearchParams } from "next/navigation.js";
import { formatAdminURL, PREFERENCE_KEYS } from "payload/shared";
import {
  Fragment,
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
} from "react";

import { BrowseByFolderButton, Link } from "../payload-compat.client.js";
import type { ResolvedEntry, ResolvedGroup, ResolvedSidebar } from "../types.js";
import { useKitText } from "../ui/KitText.js";
import { activeEntries, isCurrentPage, needsReload, openPreset } from "./active.js";
import { NAMESPACE } from "../constants.js";
import "./Sidebar.css";

type NavPreferences = { groups?: Record<string, { open?: boolean }> } | null | undefined;

type NavLink = { href: string; label: string };

const SCROLL_KEY = `${NAMESPACE}:nav-scroll`;

const readScroll = () => {
  try {
    return Number(sessionStorage.getItem(SCROLL_KEY)) || 0;
  } catch {
    return 0;
  }
};

const saveScroll = (top: number) => {
  try {
    sessionStorage.setItem(SCROLL_KEY, String(top));
  } catch {
    // Blocked storage: the nav starts at the top on each page.
  }
};

const useKeptScroll = () => {
  const { navRef } = useNav();

  useLayoutEffect(() => {
    let live = true;
    let scroller: HTMLElement | null = null;
    const save = () => saveScroll(scroller?.scrollTop ?? 0);

    // On a new page the whole nav mounts at once and navRef attaches after this effect; a microtask still runs before paint.
    queueMicrotask(() => {
      scroller = live ? navRef.current : null;
      if (!scroller) {
        return;
      }
      scroller.scrollTop = readScroll();
      scroller.addEventListener("scroll", save, { passive: true });
    });

    return () => {
      live = false;
      scroller?.removeEventListener("scroll", save);
    };
  }, [navRef]);
};

const HomeIcon = () => (
  <svg fill="none" height="16" viewBox="0 0 16 16" width="16">
    <path
      d="M2.5 7 8 2.5 13.5 7v6a.5.5 0 0 1-.5.5h-3V10H6v3.5H3a.5.5 0 0 1-.5-.5V7Z"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.3"
    />
  </svg>
);

const FixedLink = ({
  href,
  label,
  icon,
  current,
}: NavLink & { icon: ReactNode; current: boolean }) => (
  <Link
    aria-current={current ? "page" : undefined}
    className="nav__link admin-kit-nav__fixed"
    href={href}
    prefetch={false}
  >
    <span aria-hidden="true" className="admin-kit-nav__icon">
      {icon}
    </span>
    <span className="nav__link-label">{label}</span>
  </Link>
);

const NavEntry = ({
  entry,
  active,
  pathname,
  preset,
  reserveIcon,
}: {
  entry: ResolvedEntry;
  active: boolean;
  pathname: string;
  preset: string;
  reserveIcon: boolean;
}) => {
  const text = useKitText();
  const content = (
    <>
      {entry.icon || reserveIcon ? (
        <span aria-hidden="true" className="admin-kit-nav__icon">
          {entry.icon}
        </span>
      ) : null}
      <span className="nav__link-label">{entry.label}</span>
      {entry.count === undefined ? null : (
        <span className="admin-kit-nav__count">
          <span aria-hidden="true">{entry.count}</span>
          <span className="admin-kit-nav__sr-only">{text("navCount", { count: entry.count })}</span>
        </span>
      )}
    </>
  );
  const shared = { "data-active": active ? "" : undefined, id: entry.id };
  if (isCurrentPage(entry, pathname, preset)) {
    return (
      <div aria-current="page" className="nav__link" {...shared}>
        {content}
      </div>
    );
  }
  if (needsReload(entry, pathname, preset)) {
    return (
      <a className="nav__link" href={entry.href} {...shared}>
        {content}
      </a>
    );
  }
  return (
    <Link className="nav__link" href={entry.href} prefetch={false} {...shared}>
      {content}
    </Link>
  );
};

const SidebarGroup = ({
  group,
  holdsCurrent,
  preferredOpen,
  children,
}: {
  group: ResolvedGroup;
  holdsCurrent: boolean;
  preferredOpen: boolean | undefined;
  children: ReactNode;
}) => {
  const id = useId();
  const { setPreference } = usePreferences();
  const [open, setOpen] = useState(preferredOpen !== false || holdsCurrent);

  useEffect(() => {
    if (holdsCurrent) {
      setOpen(true);
    }
  }, [holdsCurrent]);

  const icon = group.icon ? (
    <span aria-hidden="true" className="admin-kit-nav__group-icon">
      {group.icon}
    </span>
  ) : null;

  if (group.collapsible === false) {
    return (
      <div className="admin-kit-nav__group">
        <p className="admin-kit-nav__group-label">
          {icon}
          <span className="admin-kit-nav__group-text">{group.label}</span>
        </p>
        <div className="admin-kit-nav__entries">{children}</div>
      </div>
    );
  }

  const toggle = () => {
    const next = !open;
    setOpen(next);
    void setPreference(PREFERENCE_KEYS.NAV, { groups: { [group.label]: { open: next } } }, true);
  };

  return (
    <div className="admin-kit-nav__group">
      <button
        aria-controls={id}
        aria-expanded={open}
        className="admin-kit-nav__group-label admin-kit-nav__group-toggle"
        onClick={toggle}
        type="button"
      >
        {icon}
        <span className="admin-kit-nav__group-text">{group.label}</span>
        <span aria-hidden="true" className="admin-kit-nav__chevron">
          <ChevronIcon direction="right" />
        </span>
      </button>
      <div className="admin-kit-nav__fold" data-open={open ? "" : undefined} id={id}>
        <div className="admin-kit-nav__entries">{children}</div>
      </div>
    </div>
  );
};

type SidebarProps = {
  sidebar: Promise<ResolvedSidebar>;
  navPreferences: NavPreferences;
};

const Sidebar = ({ sidebar: pending, navPreferences }: SidebarProps) => {
  const sidebar = use(pending);
  const pathname = usePathname();
  useKeptScroll();
  const preset = openPreset(sidebar.current, pathname, useSearchParams()?.get("preset"));
  const { config } = useConfig();

  const active = activeEntries(
    sidebar.sections.flatMap((section) => section.groups.flatMap((group) => group.entries)),
    pathname,
    preset
  );

  const folderURL = formatAdminURL({
    adminRoute: config.routes.admin,
    path: config.admin.routes.browseByFolder,
  });

  return (
    <>
      {config.folders && config.folders.browseByFolder ? (
        <BrowseByFolderButton active={pathname.startsWith(folderURL)} />
      ) : null}
      {sidebar.sections.map((section, sectionIndex) => (
        <Fragment key={section.title ?? `section-${sectionIndex}`}>
          {section.title ? <p className="admin-kit-nav__section">{section.title}</p> : null}
          {section.groups.map((group) => (
            <SidebarGroup
              group={group}
              holdsCurrent={group.entries.some((entry) => active.has(entry))}
              key={group.label}
              preferredOpen={navPreferences?.groups?.[group.label]?.open}
            >
              {group.entries.map((entry, index) => (
                <NavEntry
                  active={active.has(entry)}
                  entry={entry}
                  key={`${entry.id}-${index}`}
                  pathname={pathname}
                  preset={preset}
                  reserveIcon={group.reserveIcon && !entry.icon}
                />
              ))}
            </SidebarGroup>
          ))}
        </Fragment>
      ))}
    </>
  );
};

export const SidebarClient = (props: SidebarProps) => {
  const pathname = usePathname();
  const { config } = useConfig();
  const { t } = useTranslation();
  const home = formatAdminURL({ adminRoute: config.routes.admin, path: "" });

  return (
    <div className="admin-kit-nav">
      <FixedLink
        current={pathname === home || pathname === `${home}/`}
        href={home}
        icon={<HomeIcon />}
        label={t("general:dashboard")}
      />
      <Suspense fallback={null}>
        <Sidebar {...props} />
      </Suspense>
    </div>
  );
};
