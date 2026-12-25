"use client";

import { ChevronIcon, useConfig, useNav, usePreferences, useTranslation } from "@payloadcms/ui";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Folder, House } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation.js";
import { formatAdminURL, PREFERENCE_KEYS } from "payload/shared";
import {
  type ComponentProps,
  Fragment,
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
} from "react";

import { Link } from "../payload-compat.client";
import type { ResolvedEntry, ResolvedGroup, ResolvedSidebar } from "../types";
import { closeOnTab } from "../ui/close-on-tab";
import { useKitText } from "../ui/KitText";
import { activeEntries, isCurrentPage, needsReload, openPreset } from "./active";
import { useCollapse } from "./ShellNav";
import { NAMESPACE } from "../constants";
import "./Sidebar.css";

type NavPreferences = { groups?: Record<string, { open?: boolean }> } | null | undefined;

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

const FixedLink = ({
  href,
  label,
  icon,
  id,
  current,
  active = current,
}: {
  href: string;
  label: string;
  icon: ReactNode;
  id?: string;
  current: boolean;
  active?: boolean;
}) => {
  const { collapsed } = useCollapse();
  return (
    <Link
      aria-current={current ? "page" : undefined}
      className="nav__link"
      data-active={active ? "" : undefined}
      href={href}
      id={id}
      prefetch={false}
      title={collapsed ? label : undefined}
    >
      <span aria-hidden="true" className="admin-kit-nav__icon">
        {icon}
      </span>
      <span className="nav__link-label">{label}</span>
    </Link>
  );
};

const NavEntry = ({
  entry,
  active,
  pathname,
  preset,
  reserveIcon,
  ...menuItem
}: {
  entry: ResolvedEntry;
  active: boolean;
  pathname: string;
  preset: string;
  reserveIcon: boolean;
} & Omit<ComponentProps<"a">, "href" | "id">) => {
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
  const shared = { ...menuItem, "data-active": active ? "" : undefined, id: entry.id };
  if (isCurrentPage(entry, pathname, preset)) {
    return (
      <a aria-current="page" className="nav__link" {...shared}>
        {content}
      </a>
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

const CollapsedGroup = ({
  group,
  holdsCurrent,
  children,
}: {
  group: ResolvedGroup;
  holdsCurrent: boolean;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <DropdownMenu.Root modal={false} onOpenChange={setOpen} open={open}>
      <DropdownMenu.Trigger
        aria-label={group.label}
        className="nav__link"
        data-active={holdsCurrent ? "" : undefined}
        title={group.label}
      >
        <span aria-hidden="true" className="admin-kit-nav__icon">
          {group.icon ?? [...group.label][0]}
        </span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          className="admin-kit-nav admin-kit-nav__menu"
          collisionPadding={8}
          onKeyDown={closeOnTab(setOpen)}
          side="right"
          sideOffset={18}
        >
          <DropdownMenu.Label className="admin-kit-nav__group-label">
            {group.label}
          </DropdownMenu.Label>
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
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
  const { collapsed } = useCollapse();

  const active = activeEntries(
    sidebar.sections.flatMap((section) => section.groups.flatMap((group) => group.entries)),
    pathname,
    preset
  );

  return (
    <>
      {sidebar.sections.map((section, sectionIndex) => (
        <Fragment key={section.title ?? `section-${sectionIndex}`}>
          {section.title ? <p className="admin-kit-nav__section">{section.title}</p> : null}
          {section.groups.map((group) => {
            const holdsCurrent = group.entries.some((entry) => active.has(entry));
            const entries = group.entries.map((entry) => (
              <NavEntry
                active={active.has(entry)}
                entry={entry}
                key={entry.id}
                pathname={pathname}
                preset={preset}
                reserveIcon={group.reserveIcon && !entry.icon}
              />
            ));
            return collapsed ? (
              <CollapsedGroup group={group} holdsCurrent={holdsCurrent} key={group.label}>
                {entries.map((entry) => (
                  <DropdownMenu.Item asChild key={entry.key}>
                    {entry}
                  </DropdownMenu.Item>
                ))}
              </CollapsedGroup>
            ) : (
              <SidebarGroup
                group={group}
                holdsCurrent={holdsCurrent}
                key={group.label}
                preferredOpen={navPreferences?.groups?.[group.label]?.open}
              >
                {entries}
              </SidebarGroup>
            );
          })}
        </Fragment>
      ))}
    </>
  );
};

export const SidebarClient = (props: SidebarProps) => {
  const pathname = usePathname();
  const { config } = useConfig();
  const { t } = useTranslation();
  const adminRoute = config.routes.admin;
  const home = formatAdminURL({ adminRoute, path: "" });
  const folders = formatAdminURL({ adminRoute, path: config.admin.routes.browseByFolder });

  return (
    <div className="admin-kit-nav">
      <div className="admin-kit-nav__fixed">
        <FixedLink
          current={pathname === home || pathname === `${home}/`}
          href={home}
          icon={<House />}
          label={t("general:dashboard")}
        />
        {config.folders && config.folders.browseByFolder ? (
          <FixedLink
            active={pathname.startsWith(folders)}
            current={pathname === folders}
            href={folders}
            icon={<Folder />}
            id="browse-by-folder"
            label={t("folder:browseByFolder")}
          />
        ) : null}
      </div>
      <Suspense fallback={null}>
        <Sidebar {...props} />
      </Suspense>
    </div>
  );
};
