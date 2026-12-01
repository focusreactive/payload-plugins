"use client";

import { useConfig, useTranslation } from "@payloadcms/ui";
import { usePathname, useSearchParams } from "next/navigation.js";
import { formatAdminURL } from "payload/shared";
import { Fragment } from "react";

import { BrowseByFolderButton, Link, NavGroup } from "../payload-compat.client.js";
import type { ResolvedEntry, ResolvedSidebar } from "../types.js";
import { activeEntries } from "./active.js";
import { NAMESPACE } from "../constants.js";
import "./Sidebar.css";

type NavPreferences = { groups?: Record<string, { open?: boolean }> } | null | undefined;

const NavEntry = ({
  entry,
  active,
  pathname,
}: {
  entry: ResolvedEntry;
  active: boolean;
  pathname: string;
}) => {
  const { t } = useTranslation();
  const content = (
    <>
      {active ? <div className="nav__link-indicator" /> : null}
      {entry.icon ? (
        <span aria-hidden="true" className="admin-kit-nav__icon">
          {entry.icon}
        </span>
      ) : null}
      <span className="nav__link-label">{entry.label}</span>
      {entry.count === undefined ? null : (
        <span className="admin-kit-nav__count">
          <span aria-hidden="true">{entry.count}</span>
          <span className="admin-kit-nav__sr-only">
            {t(`${NAMESPACE}:navCount` as never, { count: entry.count } as never)}
          </span>
        </span>
      )}
    </>
  );
  if (entry.active === "path" && pathname === entry.href) {
    return (
      <div className="nav__link" id={entry.id}>
        {content}
      </div>
    );
  }
  return (
    <Link className="nav__link" href={entry.href} id={entry.id} prefetch={false}>
      {content}
    </Link>
  );
};

export const SidebarClient = ({
  sidebar,
  navPreferences,
}: {
  sidebar: ResolvedSidebar;
  navPreferences: NavPreferences;
}) => {
  const pathname = usePathname();
  const preset = useSearchParams()?.get("preset") ?? "";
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
            <div
              className="admin-kit-nav__group"
              data-icon={group.icon ? "" : undefined}
              key={group.label}
            >
              {group.icon ? (
                <span aria-hidden="true" className="admin-kit-nav__group-icon">
                  {group.icon}
                </span>
              ) : null}
              <NavGroup isOpen={navPreferences?.groups?.[group.label]?.open} label={group.label}>
                {group.entries.map((entry, index) => (
                  <NavEntry
                    active={active.has(entry)}
                    entry={entry}
                    key={`${entry.id}-${index}`}
                    pathname={pathname}
                  />
                ))}
              </NavGroup>
            </div>
          ))}
        </Fragment>
      ))}
    </>
  );
};
