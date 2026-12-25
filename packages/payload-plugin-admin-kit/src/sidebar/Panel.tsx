"use client";

import { getTranslation } from "@payloadcms/translations";
import { useConfig, useTranslation } from "@payloadcms/ui";
import { Check, FileText, Folder, LayoutDashboard, Pin, PinOff } from "lucide-react";
import { type ComponentProps, type ReactNode, useId } from "react";

import { BrandImage } from "../branding/BrandImage";
import { Link, PlainLink } from "../payload-compat.client";
import type { BrandGraphic, RecentDocument, ResolvedEntry, ResolvedGroup } from "../types";
import { useKitText } from "../ui/KitText";
import { isCurrentPage, needsReload } from "./active";
import { entriesOf, groupsOf, HOME, isQueue, type LiveSidebar, pinsOf } from "./live";
import type { Place } from "./usePlace";

type Pins = {
  pins: string[] | undefined;
  setPin: (pin: string, pinned: boolean) => void;
};

type Navigation = { place: Place; onFollow: () => void };

const EntryIcon = ({ children }: { children: ReactNode }) => (
  <span aria-hidden="true" className="admin-kit-sidebar__symbol">
    {children}
  </span>
);

const EntryLink = ({
  entry,
  place: { pathname, preset, active },
  ...props
}: { entry: ResolvedEntry; place: Place } & Omit<ComponentProps<"a">, "href">) => {
  const onItsPage = isCurrentPage(entry, pathname, preset);
  const here: "page" | "location" = isQueue(entry) || onItsPage ? "page" : "location";
  const link = {
    ...props,
    "aria-current": active.has(entry) ? here : undefined,
    href: entry.href,
    id: entry.id,
  };
  return onItsPage || needsReload(entry, pathname, preset) ? (
    <PlainLink {...link} />
  ) : (
    <Link prefetch={false} {...link} />
  );
};

const Entry = ({
  entry,
  place,
  onFollow,
  pins,
  setPin,
}: Navigation & Pins & { entry: ResolvedEntry }) => {
  const text = useKitText();
  const { i18n } = useTranslation();
  const { pin, count } = entry;
  const pinned = pin !== undefined && pins?.includes(pin);
  const action = text(pinned ? "navUnpin" : "navPin", { label: entry.label });

  return (
    <div className="admin-kit-sidebar__item">
      <EntryLink
        className="admin-kit-sidebar__link"
        entry={entry}
        onClick={onFollow}
        place={place}
        title={entry.label}
      >
        <EntryIcon>{entry.icon ?? <FileText />}</EntryIcon>
        <span className="admin-kit-sidebar__label">{entry.label}</span>
        {count === undefined ? null : (
          <span
            className={
              isQueue(entry) && count > 0 ? "admin-kit-sidebar__badge" : "admin-kit-sidebar__count"
            }
          >
            <span aria-hidden="true">{new Intl.NumberFormat(i18n.language).format(count)}</span>
            <span className="admin-kit-sidebar__sr-only">{text("navCount", { count })}</span>
          </span>
        )}
      </EntryLink>
      {pin && pins ? (
        <button
          aria-label={action}
          className="admin-kit-sidebar__pin"
          onClick={() => setPin(pin, !pinned)}
          title={action}
          type="button"
        >
          {pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
        </button>
      ) : null}
    </div>
  );
};

const PinPicker = ({ groups, pins, setPin }: Pins & { groups: ResolvedGroup[] }) =>
  groups.map((group) => {
    const links = group.entries.filter((entry) => entry.pin);
    return links.length > 0 ? (
      <section aria-label={group.label} key={group.id}>
        <h3 className="admin-kit-sidebar__heading">{group.label}</h3>
        {links.map(({ id, pin = "", icon, label }) => {
          const pinned = pins?.includes(pin) ?? false;
          return (
            <button
              aria-pressed={pinned}
              className="admin-kit-sidebar__link"
              key={id}
              onClick={() => setPin(pin, !pinned)}
              type="button"
            >
              <EntryIcon>{icon ?? <FileText />}</EntryIcon>
              <span className="admin-kit-sidebar__label">{label}</span>
              {pinned ? <Check aria-hidden="true" /> : <Pin aria-hidden="true" />}
            </button>
          );
        })}
      </section>
    ) : null;
  });

const Recents = ({
  documents,
  entries,
  place,
  onFollow,
}: Navigation & { documents: RecentDocument[]; entries: ResolvedEntry[] }) => {
  const text = useKitText();
  const { i18n } = useTranslation();
  const { config } = useConfig();
  if (documents.length === 0) {
    return null;
  }

  return (
    <>
      <h3 className="admin-kit-sidebar__heading">{text("navRecent")}</h3>
      {documents.map(({ collection, id, title, href }) => {
        const labels = config.collections.find(({ slug }) => slug === collection)?.labels;
        const name = `${title} · ${getTranslation(labels?.singular ?? collection, i18n)}`;
        const placed = entries.find((entry) => entry.collection === collection && !isQueue(entry));
        return (
          <Link
            aria-current={place.pathname === href ? "page" : undefined}
            aria-label={name}
            className="admin-kit-sidebar__document"
            href={href}
            key={`${collection}/${id}`}
            onClick={onFollow}
            prefetch={false}
            title={name}
          >
            <EntryIcon>{placed?.icon ?? <FileText />}</EntryIcon>
            <span className="admin-kit-sidebar__title" dir="auto">
              {title}
            </span>
          </Link>
        );
      })}
    </>
  );
};

const HomeLinks = ({
  entries,
  onEdit,
  ...item
}: Navigation & Pins & { entries: ResolvedEntry[]; onEdit: () => void }) => {
  const { place, onFollow, pins } = item;
  const { t } = useTranslation();
  const text = useKitText();
  const headingId = useId();
  const pinned = (pins ?? []).flatMap((pin) => entries.find((entry) => entry.pin === pin) ?? []);
  const { folders, pathname } = place;

  return (
    <>
      <Link
        aria-current={place.atHome ? "page" : undefined}
        className="admin-kit-sidebar__link"
        href={place.home}
        onClick={onFollow}
        prefetch={false}
      >
        <EntryIcon>
          <LayoutDashboard />
        </EntryIcon>
        <span className="admin-kit-sidebar__label">{t("general:dashboard")}</span>
      </Link>
      {folders ? (
        <Link
          aria-current={
            pathname === folders ? "page" : pathname.startsWith(folders) ? "location" : undefined
          }
          className="admin-kit-sidebar__link"
          href={folders}
          id="browse-by-folder"
          onClick={onFollow}
          prefetch={false}
        >
          <EntryIcon>
            <Folder />
          </EntryIcon>
          <span className="admin-kit-sidebar__label">{t("folder:browseByFolder")}</span>
        </Link>
      ) : null}
      {entries.filter(isQueue).map((entry) => (
        <Entry entry={entry} key={entry.id} {...item} />
      ))}
      {pins && entries.some((entry) => entry.pin) ? (
        <h3 className="admin-kit-sidebar__heading">
          <span id={headingId}>{text("navPinned")}</span>
          <button
            aria-describedby={headingId}
            className="admin-kit-sidebar__edit"
            onClick={onEdit}
            type="button"
          >
            {text(pinned.length > 0 ? "navPinEdit" : "navPinAdd")}
          </button>
        </h3>
      ) : null}
      {pinned.map((entry) => (
        <Entry entry={entry} key={entry.id} {...item} />
      ))}
    </>
  );
};

export type PanelProps = Navigation & {
  live: LiveSidebar;
  group: ResolvedGroup | undefined;
  logo?: BrandGraphic;
  beforeLinks: ReactNode;
  afterLinks: ReactNode;
  editing: boolean;
  onEdit: (editing: boolean) => void;
  setPin: Pins["setPin"];
  listRef: ComponentProps<"div">["ref"];
};

export const Panel = ({
  live,
  group,
  logo,
  beforeLinks,
  afterLinks,
  editing,
  onEdit,
  setPin,
  listRef,
  ...navigation
}: PanelProps) => {
  const text = useKitText();
  const entries = entriesOf(live.sections);
  const item = { ...navigation, pins: live.personal && pinsOf(live), setPin };
  const brand = logo ? <BrandImage {...logo} variant="logo" /> : text("navHome");

  return (
    <>
      <header className="admin-kit-sidebar__header">
        <h2>{editing ? text("navPinnedLinks") : (group?.label ?? brand)}</h2>
        {editing ? (
          <button className="admin-kit-sidebar__edit" onClick={() => onEdit(false)} type="button">
            {text("navPinDone")}
          </button>
        ) : null}
      </header>
      <div className="admin-kit-sidebar__list" ref={listRef}>
        <div className="admin-kit-sidebar__slot">{beforeLinks}</div>
        {editing ? (
          <PinPicker groups={groupsOf(live.sections)} {...item} />
        ) : (
          <>
            {group ? (
              group.entries.map((entry) => <Entry entry={entry} key={entry.id} {...item} />)
            ) : (
              <HomeLinks entries={entries} onEdit={() => onEdit(true)} {...item} />
            )}
            <Recents
              documents={live.recents[group?.id ?? HOME] ?? []}
              entries={entries}
              {...navigation}
            />
          </>
        )}
        <div className="admin-kit-sidebar__slot">{afterLinks}</div>
      </div>
    </>
  );
};
