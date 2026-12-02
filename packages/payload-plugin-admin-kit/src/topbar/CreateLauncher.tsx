"use client";

import { PlusIcon, toast, useConfig, useDocumentDrawer, useTranslation } from "@payloadcms/ui";
import { useRouter } from "next/navigation.js";
import { formatAdminURL } from "payload/shared";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { NAMESPACE } from "../constants.js";
import type { CreateItem } from "../types.js";
import "./TopBar.css";

export type CreateLauncherProps = {
  collections: CreateItem[];
  variant: "menu" | "tiles";
  icons?: Record<string, ReactNode>;
};

const CreateOption = ({
  item,
  className,
  role,
  onOpen,
  icon,
}: {
  item: CreateItem;
  className: string;
  role?: "menuitem";
  onOpen?: () => void;
  icon?: ReactNode;
}) => {
  const { t } = useTranslation();
  const router = useRouter();
  const { config } = useConfig();
  const [Drawer, , { closeDrawer, openDrawer }] = useDocumentDrawer({
    collectionSlug: item.slug,
  });
  const text = (key: string, values?: Record<string, unknown>) =>
    t(`${NAMESPACE}:${key}` as never, values as never);

  return (
    <>
      <button
        className={className}
        onClick={() => {
          onOpen?.();
          openDrawer();
        }}
        role={role}
        type="button"
      >
        <span aria-hidden="true" className="admin-kit-create__icon">
          {icon ?? <PlusIcon />}
        </span>
        <span>{text("createItem", { label: item.label })}</span>
      </button>
      <Drawer
        onSave={({ doc, operation }) => {
          if (operation !== "create") {
            return;
          }
          closeDrawer();
          const href = formatAdminURL({
            adminRoute: config.routes.admin,
            path: `/collections/${item.slug}/${encodeURIComponent(String(doc.id))}`,
          });
          toast.success(text("createSaved", { label: item.label }), {
            action: { label: text("createOpen"), onClick: () => router.push(href) },
          });
        }}
      />
    </>
  );
};

const CreateMenu = ({ collections }: { collections: CreateItem[] }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const items = () => [
    ...(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
  ];

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) {
      trigger.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    items()[0]?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        close(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, close]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close(true);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step === undefined) {
      return;
    }
    event.preventDefault();
    const all = items();
    const index = all.indexOf(document.activeElement as HTMLButtonElement);
    all[(index + step + all.length) % all.length]?.focus();
  };

  return (
    <div className="admin-kit-create" onKeyDown={open ? onKeyDown : undefined} ref={root}>
      <button
        aria-controls={menuId}
        aria-expanded={open}
        aria-haspopup="menu"
        className="admin-kit-create__trigger"
        onClick={() => setOpen((current) => !current)}
        ref={trigger}
        type="button"
      >
        <span aria-hidden="true" className="admin-kit-create__icon">
          <PlusIcon />
        </span>
        <span className="admin-kit-create__label">{t(`${NAMESPACE}:createButton` as never)}</span>
      </button>
      <div className="admin-kit-create__menu" hidden={!open} id={menuId} role="menu">
        {collections.map((item) => (
          <CreateOption
            className="admin-kit-create__option"
            item={item}
            key={item.slug}
            onOpen={() => close(false)}
            role="menuitem"
          />
        ))}
      </div>
    </div>
  );
};

export const CreateLauncher = ({ collections, variant, icons }: CreateLauncherProps): ReactNode => {
  if (collections.length === 0) {
    return null;
  }
  if (variant === "menu") {
    return <CreateMenu collections={collections} />;
  }
  return (
    <div className="admin-kit-create-tiles">
      {collections.map((item) => (
        <CreateOption
          className="admin-kit-create-tiles__tile"
          icon={icons?.[item.slug]}
          item={item}
          key={item.slug}
        />
      ))}
    </div>
  );
};
