"use client";

import { useTranslation } from "@payloadcms/ui";
import { Folder, House, LogOut, PanelLeft, X } from "lucide-react";
import type { ComponentProps, MouseEvent, ReactNode } from "react";

import { Link, PlainLink, SettingsMenuButton } from "../payload-compat.client";
import type { ResolvedGroup, ResolvedSection } from "../types";
import { useKitText } from "../ui/KitText";
import { HOME, isQueue } from "./live";
import { NavLink } from "./NavLink";
import type { Place } from "./usePlace";

const COUNT_MAX = 99;

const initialsOf = (name: string) =>
  name
    .split(/[\s@.]+/u)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase())
    .join("");

const waitingIn = (group: ResolvedGroup) =>
  group.entries.filter(isQueue).reduce((sum, { count = 0 }) => sum + count, 0);

const AreaFace = ({
  icon,
  label,
  waiting = 0,
}: {
  icon: ReactNode;
  label: string;
  waiting?: number;
}) => (
  <>
    <span aria-hidden="true" className="admin-kit-sidebar__glyph">
      {icon}
      {waiting > 0 ? (
        <span className="admin-kit-sidebar__badge">
          {waiting > COUNT_MAX ? `${COUNT_MAX}+` : waiting}
        </span>
      ) : null}
    </span>
    <span className="admin-kit-sidebar__caption">{label}</span>
  </>
);

export type RailProps = {
  sections: ResolvedSection[];
  place: Place;
  panelId: string;
  shown: string | undefined;
  countsShownFor: string | undefined;
  collapsed: boolean;
  narrow: boolean;
  viewerName: string;
  settingsMenu: ReactNode[];
  logoutButton: ReactNode;
  areasRef: ComponentProps<"div">["ref"];
  onToggle: () => void;
  onHome: (event: MouseEvent) => void;
  onPick: (event: MouseEvent, area: string) => void;
  onFollow: () => void;
};

export const Rail = ({
  sections,
  place,
  panelId,
  shown,
  countsShownFor,
  collapsed,
  narrow,
  viewerName,
  settingsMenu,
  logoutButton,
  areasRef,
  onToggle,
  onHome,
  onPick,
  onFollow,
}: RailProps) => {
  const { t } = useTranslation();
  const text = useKitText();
  const toggleLabel = text(narrow ? "navClose" : collapsed ? "navExpand" : "navCollapse");
  const accountLabel = text("navAccount", { name: viewerName });

  const describe = (group: ResolvedGroup) => {
    const open = group.entries.find((entry) => place.active.has(entry));
    const queues = group.entries.filter(isQueue).map((entry) => {
      const waiting = `${entry.label} (${entry.count ?? 0})`;
      return entry === open ? text("navCurrent", { label: waiting }) : waiting;
    });
    const link = open && !isQueue(open) && open.label !== group.label ? [open.label] : [];
    return [group.label, ...link, ...queues].join(" · ");
  };

  const home = {
    "aria-controls": panelId,
    "aria-current": place.atHome ? ("location" as const) : undefined,
    "aria-expanded": shown === HOME,
    children: <AreaFace icon={<House />} label={text("navHome")} />,
    className: "admin-kit-sidebar__area",
    href: place.home,
    onClick: onHome,
    title: text("navHome"),
  };

  return (
    <nav aria-label={text("navAreas")} className="admin-kit-sidebar__rail">
      <button
        aria-expanded={!collapsed}
        aria-label={toggleLabel}
        className="admin-kit-sidebar__toggle"
        onClick={onToggle}
        title={toggleLabel}
        type="button"
      >
        {narrow ? <X aria-hidden="true" /> : <PanelLeft aria-hidden="true" />}
      </button>
      <div className="admin-kit-sidebar__areas" ref={areasRef}>
        {place.atHome ? <PlainLink {...home} /> : <Link prefetch={false} {...home} />}
        {sections.map(({ title, groups }) => (
          <div
            aria-label={title}
            className="admin-kit-sidebar__section"
            key={groups[0]?.id}
            role={title ? "group" : undefined}
          >
            {groups.map((group) => {
              const name = describe(group);
              const countsShown = countsShownFor === HOME || countsShownFor === group.id;
              return (
                <button
                  aria-controls={panelId}
                  aria-current={
                    group.entries.some((entry) => place.active.has(entry)) ? "location" : undefined
                  }
                  aria-expanded={shown === group.id}
                  aria-label={name}
                  className="admin-kit-sidebar__area"
                  key={group.id}
                  onClick={(event) => onPick(event, group.id)}
                  title={name}
                  type="button"
                >
                  <AreaFace
                    icon={group.icon ?? <Folder />}
                    label={group.label}
                    waiting={countsShown ? 0 : waitingIn(group)}
                  />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <SettingsMenuButton settingsMenu={settingsMenu} />
      {logoutButton ? (
        <div className="admin-kit-sidebar__logout">{logoutButton}</div>
      ) : (
        <Link
          aria-label={t("authentication:logOut")}
          className="admin-kit-sidebar__exit"
          href={place.logout}
          prefetch={false}
          title={t("authentication:logOut")}
        >
          <LogOut aria-hidden="true" />
        </Link>
      )}
      <NavLink
        aria-current={place.pathname === place.account ? "page" : undefined}
        aria-label={accountLabel}
        className="admin-kit-sidebar__account"
        href={place.account}
        onClick={onFollow}
        title={accountLabel}
      >
        {initialsOf(viewerName)}
      </NavLink>
    </nav>
  );
};
