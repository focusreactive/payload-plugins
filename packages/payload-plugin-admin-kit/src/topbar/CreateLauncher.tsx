"use client";

import { PlusIcon, useDocumentDrawer, useTranslation } from "@payloadcms/ui";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useRouter } from "next/navigation.js";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { NAMESPACE } from "../constants.js";
import type { CreateItem } from "../types.js";
import "./TopBar.css";

export type CreateLauncherProps = {
  collections: CreateItem[];
  variant: "menu" | "tiles";
  icons?: Record<string, ReactNode>;
};

type OpenDrawer = () => void;

const useCreateDrawer = (slug: string) => {
  const router = useRouter();
  const [Drawer, , { openDrawer }] = useDocumentDrawer({ collectionSlug: slug });

  const drawer = (
    <Drawer
      onSave={({ operation }) => {
        // Payload's drawer already shows its own toast and loads the new document.
        if (operation === "create") {
          router.refresh();
        }
      }}
    />
  );
  return { drawer, openDrawer };
};

const OptionLabel = ({ item, icon }: { item: CreateItem; icon?: ReactNode }) => {
  const { t } = useTranslation();

  return (
    <>
      <span aria-hidden="true" className="admin-kit-create__icon">
        {icon ?? <PlusIcon />}
      </span>
      <span>{t(`${NAMESPACE}:createItem` as never, { label: item.label } as never)}</span>
    </>
  );
};

const CreateTile = ({ item, icon }: { item: CreateItem; icon?: ReactNode }) => {
  const { drawer, openDrawer } = useCreateDrawer(item.slug);

  return (
    <>
      <button className="admin-kit-create-tiles__tile" onClick={openDrawer} type="button">
        <OptionLabel icon={icon} item={item} />
      </button>
      {drawer}
    </>
  );
};

const MenuDrawer = ({
  item,
  register,
}: {
  item: CreateItem;
  register: (slug: string, openDrawer: OpenDrawer | undefined) => void;
}) => {
  const { drawer, openDrawer } = useCreateDrawer(item.slug);

  useEffect(() => {
    register(item.slug, openDrawer);
    return () => register(item.slug, undefined);
  }, [item.slug, openDrawer, register]);

  return drawer;
};

const CreateMenu = ({ collections }: { collections: CreateItem[] }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const drawers = useRef(new Map<string, OpenDrawer>());
  const openingDrawer = useRef(false);

  const register = useCallback((slug: string, openDrawer: OpenDrawer | undefined) => {
    if (openDrawer) {
      drawers.current.set(slug, openDrawer);
    } else {
      drawers.current.delete(slug);
    }
  }, []);

  return (
    <div className="admin-kit-create">
      <DropdownMenu.Root modal={false} onOpenChange={setOpen} open={open}>
        <DropdownMenu.Trigger className="admin-kit-create__trigger" type="button">
          <span aria-hidden="true" className="admin-kit-create__icon">
            <PlusIcon />
          </span>
          <span className="admin-kit-create__label">{t(`${NAMESPACE}:createButton` as never)}</span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            className="admin-kit-create__menu"
            onCloseAutoFocus={(event) => {
              // Radix refocuses the trigger, which now sits behind the drawer the item opened.
              if (openingDrawer.current) {
                openingDrawer.current = false;
                event.preventDefault();
              }
            }}
            onKeyDown={(event) => {
              // Radix swallows Tab inside a menu, so without this the menu stays open on Tab.
              if (event.key === "Tab") {
                setOpen(false);
              }
            }}
            sideOffset={7}
          >
            {collections.map((item) => (
              <DropdownMenu.Item
                className="admin-kit-create__option"
                key={item.slug}
                onSelect={() => {
                  openingDrawer.current = true;
                  drawers.current.get(item.slug)?.();
                }}
              >
                <OptionLabel item={item} />
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {collections.map((item) => (
        <MenuDrawer item={item} key={item.slug} register={register} />
      ))}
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
        <CreateTile icon={icons?.[item.slug]} item={item} key={item.slug} />
      ))}
    </div>
  );
};
